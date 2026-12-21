// Lock in a date on the year-round calendar poll and notify (server-only).
//
// Shared by the admin "Confirm this date" route (/api/push/game-confirmed)
// and the auto-confirm step of the daily poll-housekeeping cron. Notifies:
//
//   * everyone who said yes to that date:
//       "Game on: Sat 6 Dec at 7:30pm" / "5 playing so far: Toby, Harry, …"
//   * everyone else with notifications on (except anyone who said no):
//       "Game on, are you in?" / "Sat 6 Dec at 7:30pm. 5 in so far. Tap to join."
//
// `actorUserId` (the admin who confirmed) is not notified; the cron passes
// null so no one is left out.
//
// The confirmation itself is the push_sends row (kind "game-confirmed",
// ref = the YYYY-MM-DD date). It doubles as the idempotency key (confirming
// the same date twice sends nothing) and is what the calendar page,
// MeDashboard, calendar.ics and the game-weekend / game-day reminders read to
// know a date is locked in. It stays even if every send fails: the date is
// still confirmed.
//
// Cancelling records a "game-cancelled" row (ref = date) so the auto-confirm
// cron leaves that night alone; an admin confirming it again clears it.
//
// `dryRun` reads everything but writes nothing and sends nothing.
//
// Pass a service-role client (createSupabaseServiceClient).

import type { SupabaseClient } from "@supabase/supabase-js";
import { sendPushToUsers, type PushResult } from "@/lib/push";
import {
  claimPushSend,
  fetchPushSendRefs,
  formatIsoDateShort,
  formatStartTime,
  reachablePushUserIds,
  releasePushSend,
  todayIsoLondon,
} from "@/lib/push-sends";

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

export type ConfirmDateOptions = {
  /** The user who confirmed (not notified). null/undefined = nobody excluded. */
  actorUserId?: string | null;
  /** Read only: no push_sends row, no pushes. */
  dryRun?: boolean;
};

export type ConfirmDateResult =
  | { ok: false; status: number; error: string }
  | { ok: true; date: string; alreadyConfirmed: true }
  | {
      ok: true;
      dryRun: true;
      date: string;
      inCount: number;
      yes: { recipients: number };
      others: { recipients: number };
      errors?: string[];
    }
  | {
      ok: true;
      confirmed: true;
      date: string;
      yes: { recipients: number; sent: number };
      others: { recipients: number; sent: number };
      errors?: string[];
    };

/** "Toby, Harry and Sam" / "Toby, Harry, Sam and 3 others". */
export function namesPreview(names: string[], max = 3): string {
  if (names.length === 0) return "";
  if (names.length <= max) {
    return names.length === 1
      ? names[0]
      : `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}`;
  }
  const rest = names.length - max;
  return `${names.slice(0, max).join(", ")} and ${rest} other${rest === 1 ? "" : "s"}`;
}

export async function confirmDate(
  sb: SupabaseClient,
  optionId: string,
  opts: ConfirmDateOptions = {},
): Promise<ConfirmDateResult> {
  const actor = opts.actorUserId ?? null;
  const dryRun = opts.dryRun === true;
  const fail = (status: number, error: string): ConfirmDateResult => ({
    ok: false,
    status,
    error,
  });

  const { data: option, error: optionErr } = await sb
    .from("poll_options")
    .select("id, game_date, start_time")
    .eq("id", optionId)
    .maybeSingle();
  if (optionErr) return fail(500, `option fetch: ${optionErr.message}`);
  if (!option) return fail(404, "calendar date not found");

  const { game_date: date, start_time: startTime } = option as {
    id: string;
    game_date: string;
    start_time: string | null;
  };
  if (!ISO_DATE.test(date)) return fail(500, "calendar date is malformed");
  if (date < todayIsoLondon()) return fail(400, "that date has already passed");

  // ---- Who's in? (every option on that date, in case two polls share it) -----
  const { data: sameDay, error: sameDayErr } = await sb
    .from("poll_options")
    .select("id")
    .eq("game_date", date);
  if (sameDayErr) return fail(500, `options fetch: ${sameDayErr.message}`);
  const optionIds = Array.from(
    new Set([optionId, ...((sameDay ?? []) as { id: string }[]).map((o) => o.id)]),
  );

  const { data: rsvpRows, error: rsvpErr } = await sb
    .from("rsvps")
    .select("user_id, response")
    .in("poll_option_id", optionIds);
  if (rsvpErr) return fail(500, `rsvps fetch: ${rsvpErr.message}`);
  const rsvps = (rsvpRows ?? []) as { user_id: string; response: string }[];
  const yes = new Set(rsvps.filter((r) => r.response === "yes").map((r) => r.user_id));
  const no = new Set(
    rsvps.filter((r) => r.response === "no" && !yes.has(r.user_id)).map((r) => r.user_id),
  );

  // ---- Record the confirmation (idempotency key) ------------------------------
  const errors: string[] = [];
  // An admin confirming by hand overrides an earlier cancellation of this date.
  // Best effort: a leftover marker only matters to auto-confirm, which skips
  // confirmed dates anyway.
  const clearCancelled = async () => {
    if (actor === null) return;
    const clearErr = await releasePushSend(sb, "game-cancelled", date);
    if (clearErr) errors.push(`clear cancellation: ${clearErr}`);
  };

  if (dryRun) {
    const existing = await fetchPushSendRefs(sb, "game-confirmed", [date]);
    if (existing.error) return fail(503, `confirmed dates: ${existing.error}`);
    if (existing.refs.has(date)) return { ok: true, date, alreadyConfirmed: true };
  } else {
    const claim = await claimPushSend(sb, "game-confirmed", date);
    if (claim.status === "error") {
      console.error("[game-confirm] claim failed", claim.error);
      return fail(503, `couldn't record the confirmation: ${claim.error}`);
    }
    await clearCancelled();
    if (claim.status === "duplicate") return { ok: true, date, alreadyConfirmed: true };
  }

  // ---- Build messages ------------------------------------------------------------
  let yesNames: string[] = [];
  if (yes.size > 0) {
    const { data: userRows, error: usersErr } = await sb
      .from("user_directory")
      .select("user_id, player_name")
      .in("user_id", Array.from(yes));
    if (usersErr) errors.push(`names fetch: ${usersErr.message}`);
    yesNames = ((userRows ?? []) as { user_id: string; player_name: string }[])
      .map((u) => u.player_name)
      .filter(Boolean)
      .sort((a, b) => a.localeCompare(b));
  }

  let reachable: string[] = [];
  try {
    reachable = await reachablePushUserIds(sb);
  } catch (err) {
    errors.push(err instanceof Error ? err.message : String(err));
  }

  const yesRecipients = Array.from(yes).filter((id) => id !== actor);
  const otherRecipients = reachable.filter(
    (id) => id !== actor && !yes.has(id) && !no.has(id),
  );
  const inCount = yes.size;

  if (dryRun) {
    return {
      ok: true,
      dryRun: true,
      date,
      inCount,
      yes: { recipients: yesRecipients.length },
      others: { recipients: otherRecipients.length },
      ...(errors.length > 0 ? { errors } : {}),
    };
  }

  const day = formatIsoDateShort(date);
  const time = formatStartTime(startTime);
  const when = time ? `${day} at ${time}` : day;
  const webUrl = `/games/poll?date=${date}`;
  const preview = namesPreview(yesNames);

  const empty: PushResult = { sent: 0, errors: [] };
  const [yesResult, othersResult] = await Promise.all([
    yesRecipients.length > 0
      ? sendPushToUsers(yesRecipients, {
          title: `Game on: ${when}`,
          body: preview
            ? `${inCount} playing so far: ${preview}. See you there!`
            : "You're in. See you there!",
          url: "/",
          webUrl,
          type: "game-confirmed",
        })
      : Promise.resolve(empty),
    otherRecipients.length > 0
      ? sendPushToUsers(otherRecipients, {
          title: "Game on, are you in?",
          body: `${when}. ${inCount === 0 ? "Be the first in" : `${inCount} in so far`}. Tap to join.`,
          url: "/",
          webUrl,
          type: "game-confirmed",
          rsvp: { optionIds: [optionId], lastDate: date },
        })
      : Promise.resolve(empty),
  ]);
  errors.push(...yesResult.errors, ...othersResult.errors);
  if (errors.length > 0) console.error("[game-confirm] send errors", errors);

  return {
    ok: true,
    confirmed: true,
    date,
    yes: { recipients: yesRecipients.length, sent: yesResult.sent },
    others: { recipients: otherRecipients.length, sent: othersResult.sent },
    ...(errors.length > 0 ? { errors } : {}),
  };
}

// ---- Cancel an already-confirmed date (the inverse of confirmDate) ----------
//
// Undoes BOTH places a date can be "confirmed":
//
//   1. The push_sends row (kind "game-confirmed", ref = date) — this is what
//      the calendar page, calendar.ics and the game-day/weekend reminders
//      actually read. Deleting it is the main fix: it makes the calendar
//      feed stop publishing the night and stops "Poker tonight" from going
//      out, with no separate approval needed (see push-sends.ts's
//      releasePushSend — it's an idempotency marker, not player history).
//   2. Any poll directly confirmed (status='confirmed', confirmed_option_id
//      set) on an option sharing this game_date. In the normal flow through
//      the calendar's "Confirm this date" button this never applies (that
//      path only ever touches push_sends — see confirmDate above), but an
//      old one-off weekend poll could independently reach 'confirmed' via
//      the per-weekend "verdict pass" that used to run in the
//      poll-housekeeping cron (removed G1, 14 Dec 2026 — that old poll
//      system is gone, but its already-confirmed rows weren't deleted), and
//      if that poll's date happens to match the calendar day being
//      cancelled, calendar.ics's "status='confirmed'" branch would otherwise
//      keep publishing it. Swept up the same way confirmDate finds "every
//      option on that date, in case two polls share it".
//
// Fails with a clear error if NEITHER place currently shows the date as
// confirmed — this must not be able to "cancel" a date that was never
// locked in.
export type CancelDateOptions = {
  /** The admin cancelling (not notified). null/undefined = nobody excluded. */
  actorUserId?: string | null;
  /** Send the "Game's off" push to the same audience confirmDate would have notified. */
  notify?: boolean;
};

export type CancelDateResult =
  | { ok: false; status: number; error: string }
  | {
      ok: true;
      date: string;
      cancelled: true;
      /** Poll ids whose status was flipped back from 'confirmed' (usually empty). */
      pollsCancelled: string[];
      notified?: { recipients: number; sent: number };
      errors?: string[];
    };

export async function cancelDate(
  sb: SupabaseClient,
  optionId: string,
  opts: CancelDateOptions = {},
): Promise<CancelDateResult> {
  const actor = opts.actorUserId ?? null;
  const notify = opts.notify === true;
  const fail = (status: number, error: string): CancelDateResult => ({
    ok: false,
    status,
    error,
  });

  const { data: option, error: optionErr } = await sb
    .from("poll_options")
    .select("id, game_date, start_time")
    .eq("id", optionId)
    .maybeSingle();
  if (optionErr) return fail(500, `option fetch: ${optionErr.message}`);
  if (!option) return fail(404, "calendar date not found");

  const { game_date: date } = option as { id: string; game_date: string; start_time: string | null };
  if (!ISO_DATE.test(date)) return fail(500, "calendar date is malformed");

  // ---- Every option on that date, in case two polls share it -----------------
  const { data: sameDay, error: sameDayErr } = await sb
    .from("poll_options")
    .select("id")
    .eq("game_date", date);
  if (sameDayErr) return fail(500, `options fetch: ${sameDayErr.message}`);
  const optionIds = Array.from(
    new Set([optionId, ...((sameDay ?? []) as { id: string }[]).map((o) => o.id)]),
  );

  // ---- 1. The push_sends confirmation ----------------------------------------
  const existing = await fetchPushSendRefs(sb, "game-confirmed", [date]);
  if (existing.error) return fail(503, `confirmed dates: ${existing.error}`);
  const hadPushSend = existing.refs.has(date);

  // ---- 2. Any poll directly confirmed on one of these options ----------------
  const { data: confirmedPolls, error: pollsErr } = await sb
    .from("polls")
    .select("id")
    .eq("status", "confirmed")
    .in("confirmed_option_id", optionIds);
  if (pollsErr) return fail(500, `polls fetch: ${pollsErr.message}`);
  const pollIds = ((confirmedPolls ?? []) as { id: string }[]).map((p) => p.id);

  if (!hadPushSend && pollIds.length === 0) {
    return fail(400, "that date isn't confirmed");
  }

  // ---- Remember the cancellation ----------------------------------------------
  // Written before anything is undone: without it, the next auto-confirm run
  // would lock the night straight back in from the same votes.
  const marker = await claimPushSend(sb, "game-cancelled", date);
  if (marker.status === "error") {
    console.error("[game-confirm] cancel marker failed", marker.error);
    return fail(503, `couldn't record the cancellation, nothing was changed: ${marker.error}`);
  }

  // ---- Undo both --------------------------------------------------------------
  if (hadPushSend) {
    const releaseErr = await releasePushSend(sb, "game-confirmed", date);
    if (releaseErr) return fail(503, `couldn't clear the confirmation: ${releaseErr}`);
  }

  if (pollIds.length > 0) {
    const { error: updErr } = await sb
      .from("polls")
      .update({ status: "cancelled", confirmed_option_id: null, updated_at: new Date().toISOString() })
      .in("id", pollIds)
      .eq("status", "confirmed"); // defensive: only touch rows still confirmed
    if (updErr) return fail(500, `polls update: ${updErr.message}`);
  }

  // ---- Optional "Game's off" alert, same audience confirmDate would notify ---
  const errors: string[] = [];
  let notified: { recipients: number; sent: number } | undefined;
  if (notify) {
    const { data: rsvpRows, error: rsvpErr } = await sb
      .from("rsvps")
      .select("user_id, response")
      .in("poll_option_id", optionIds);
    if (rsvpErr) errors.push(`rsvps fetch: ${rsvpErr.message}`);
    const rsvps = (rsvpRows ?? []) as { user_id: string; response: string }[];
    const yes = new Set(rsvps.filter((r) => r.response === "yes").map((r) => r.user_id));
    const no = new Set(
      rsvps.filter((r) => r.response === "no" && !yes.has(r.user_id)).map((r) => r.user_id),
    );

    let reachable: string[] = [];
    try {
      reachable = await reachablePushUserIds(sb);
    } catch (err) {
      errors.push(err instanceof Error ? err.message : String(err));
    }

    // Same split confirmDate uses (yes voters + everyone else reachable,
    // minus anyone who said no), merged into one recipient list — the
    // cancellation notice doesn't need confirmDate's "you're in" / "are you
    // in?" distinction.
    const yesRecipients = Array.from(yes).filter((id) => id !== actor);
    const otherRecipients = reachable.filter(
      (id) => id !== actor && !yes.has(id) && !no.has(id),
    );
    const recipients = Array.from(new Set([...yesRecipients, ...otherRecipients]));

    const day = formatIsoDateShort(date);
    const result: PushResult =
      recipients.length > 0
        ? await sendPushToUsers(recipients, {
            title: `Game's off: ${day}`,
            body: "Sorry — that one's cancelled.",
            url: "/",
            webUrl: `/games/poll?date=${date}`,
            type: "game-confirmed",
          })
        : { sent: 0, errors: [] };
    errors.push(...result.errors);
    notified = { recipients: recipients.length, sent: result.sent };
    if (errors.length > 0) console.error("[game-confirm] cancel-alert send errors", errors);
  }

  return {
    ok: true,
    date,
    cancelled: true,
    pollsCancelled: pollIds,
    ...(notified ? { notified } : {}),
    ...(errors.length > 0 ? { errors } : {}),
  };
}
