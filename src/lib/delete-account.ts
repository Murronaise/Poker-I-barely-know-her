// Self-service "Delete my account" — the pure decision logic behind
// POST /api/account/delete, kept separate from the route so it can be
// unit-tested with a mocked Supabase client (same pattern as the one
// game-confirm.ts/game-confirm.test.ts already use for this kind of
// server-only, service-role action).
//
// What this does NOT touch: game history. `games`/`game_players` are keyed
// by the player's NAME (a plain TEXT column, no FK — see
// supabase/migrations/create_games_tables.sql), never by auth.users.id, so
// deleting the auth user can never cascade into them. Confirmed by reading
// that migration directly rather than assuming the backlog item's premise.
//
// What deleting the auth.users row DOES cascade or null out — confirmed by
// reading every `REFERENCES auth.users(id)` across supabase/migrations/:
//
//   CASCADE (removed together with the account):
//     - public.users (the player-name/profile row, create_users_table.sql)
//     - notification_preferences (create_notification_preferences.sql)
//     - rsvps.user_id (yearly-calendar votes, create_polls.sql)
//     - push_tokens (create_push_tokens.sql)
//     - web_push_subscriptions (create_web_push_subscriptions.sql)
//     - chip_count_requests.user_id (20261214_chip_count_requests.sql) — a
//       deleted account's own past chip-count requests go with it,
//       including any declined ones that fed the "past miscounts" signal
//       (countDeclinedRequests in src/lib/chip-requests.ts). Accepted
//       trade-off: that signal is explicitly keyed by user_id, which this
//       feature is removing, and the backlog's whole premise is "only game
//       history survives, because it's keyed by name" — this table isn't
//       game history.
//     - feedback.user_id (20261215_feedback.sql) — messages a deleted account
//       sent through "Send feedback" go with it (they're named, so they
//       belong to the person who is leaving).
//     - payment_claims.claimed_by (create_payment_claims.sql) — a deleted
//       account's own payment claims vanish with it (same judgment call).
//
//   KEPT FOR UP TO A WEEK after the night, name included, then tidied away:
//     - night_changes (20261222_drop_out_alerts.sql) — going in or out of a
//       locked-in night, so the hosts can still be told who's pulled out.
//
//   SET NULL (the account reference is cleared, the row itself stays):
//     - games.created_by, live_games.created_by
//     - game_settlements.settled_by, payment_claims.resolved_by
//     - polls.created_by (see the NOT NULL note below)
//     - rsvps.added_by (answers a host added, 20261222_rsvps_added_by.sql)
//     - site_visits.user_id (the rows hold an email too, so deleteOwnAccount removes them itself)
//     - the phase_c_admin.sql / phase_a_settlement.sql / phase_e_media.sql
//       audit columns (deleted_by, actor_id, created_by, updated_by,
//       uploaded_by)
//
// Known latent DB bug this code must survive without crashing or leaking a
// raw error to a player: `polls.created_by` is declared
// `UUID NOT NULL REFERENCES auth.users(id) ON DELETE SET NULL` — NOT NULL
// and ON DELETE SET NULL can never both hold. Postgres accepts the
// contradiction at CREATE TABLE time and only catches it when the FK action
// actually fires: deleting an auth.users row that has ever created a poll
// fails with a not-null violation, not a silent SET NULL. The only INSERT
// into `polls` anywhere in src/ is the admin-gated
// POST /api/polls/initialize-calendar (checked every call site), so in
// practice this can only bite an admin account that has run that route — a
// one-line fix is written as
// supabase/migrations/20261214_polls_created_by_nullable.sql (marked NOT
// YET APPLIED). This module does not depend on that migration landing:
// every deleteUser failure, whatever the cause, is turned into the same
// friendly message below rather than a raw Postgres/GoTrue error.

import type { SupabaseClient } from "@supabase/supabase-js";
import { isAdminDb } from "@/lib/auth";
import { noteAccountGoing } from "@/lib/night-changes";
import { todayUkIso } from "@/lib/format";

export type DeleteOwnAccountResult =
  | { ok: true }
  | { ok: false; status: number; error: string };

export const DELETE_ACCOUNT_GENERIC_FAILURE =
  "This account can't be deleted automatically right now. Send us feedback from What's New and we'll sort it out.";

export const DELETE_ACCOUNT_ADMIN_BLOCKED =
  "You're a host, so you can't delete your own account here. Ask another host to take you off the hosts list first.";

export const DELETE_ACCOUNT_HOST_BLOCKED = "You host a group. Hand it to somebody else, or close it, then delete your account.";

/**
 * Deletes the given user's own auth account (and, via DB cascades, the
 * things that are genuinely theirs — see the module doc above). Never
 * accepts or trusts any id but the one the caller already authenticated as;
 * the route this backs must pass `user` straight from
 * `(await serverClient.auth.getUser()).data.user`, never anything read from
 * a request body.
 *
 * `serviceClient` must be a service-role client — both the admin-status
 * check (read here with the service role so it can't be blocked by RLS) and
 * `auth.admin.deleteUser` require it.
 */
export async function deleteOwnAccount(
  serviceClient: SupabaseClient,
  user: { id: string; email?: string | null },
): Promise<DeleteOwnAccountResult> {
  if (!user.id) {
    return { ok: false, status: 400, error: "missing user id" };
  }

  // Admins can't self-delete through this flow — see module doc. Admin
  // status is a roster (users.is_admin), not one fixed email (src/lib/auth.ts),
  // so this blocks ANY admin account, not just a single hard-coded one.
  const admin = await isAdminDb(serviceClient, user.email);
  if (admin) {
    return { ok: false, status: 403, error: DELETE_ACCOUNT_ADMIN_BLOCKED };
  }

  // Nobody would be left to run it.
  let hosting: unknown[] | null;
  try {
    const { data, error: unread } = await serviceClient.from("group_members").select("id").eq("user_id", user.id).eq("role", "host").is("left_at", null).limit(1);
    if (unread) throw unread;
    hosting = data;
  } catch (err) {
    console.error("[delete-account] couldn't tell if they host a group:", err);
    return { ok: false, status: 500, error: DELETE_ACCOUNT_GENERIC_FAILURE };
  }
  if (hosting?.length) return { ok: false, status: 409, error: DELETE_ACCOUNT_HOST_BLOCKED };

  // If they're in for a locked-in night, the hosts need to know. Noted first, while there's still a
  // name to give them. If the deletion fails they're still in, so nothing's sent.
  await noteAccountGoing(serviceClient, user.id, todayUkIso());

  const { error } = await serviceClient.auth.admin.deleteUser(user.id);
  if (error) {
    // Never leak a raw Postgres/GoTrue error to the player. Log the real
    // reason for whoever's debugging — flagging the known polls.created_by
    // bug distinctly so it's easy to spot in logs — but show everyone the
    // same friendly message regardless of cause.
    const msg = error.message || "unknown error";
    const looksLikePollsBug =
      /polls/i.test(msg) && /created_by|not.?null|null value/i.test(msg);
    console.error(
      looksLikePollsBug
        ? "[delete-account] deleteUser failed — looks like the known polls.created_by NOT NULL bug:"
        : "[delete-account] deleteUser failed:",
      msg,
    );
    return { ok: false, status: 500, error: DELETE_ACCOUNT_GENERIC_FAILURE };
  }

  // The database only blanks the login on these, and each one also holds their email and name.
  // The account's gone by now, so if this fails it isn't their problem: they're wiped at six months.
  try {
    const { error: visitsError } = await serviceClient.from("site_visits").delete().eq("visitor_key", `u:${user.id}`);
    if (visitsError) throw new Error(visitsError.message);
  } catch (err) {
    console.error("[delete-account] their visits are still in the log:", err);
  }

  return { ok: true };
}
