// Personal invites: the host sends a player a link, and turning their card over
// signs them in as themselves. Server only: every function here takes the
// service-role client, and player_invites is closed to everyone else.

import { createHash, randomBytes, randomUUID } from "node:crypto";
import type { SupabaseClient } from "@supabase/supabase-js";
import { deadInvite, type InviteState } from "@/lib/invite-words";
import { NO_EMAIL_DOMAIN } from "@/lib/no-email";
import { escapeIlike } from "@/lib/sql-escape";

export const INVITE_DAYS = 7;
const CODE = /^[A-Za-z0-9_-]{22}$/;

export type InviteRow = {
  id: string;
  player_name: string;
  created_at: string;
  expires_at: string;
  used_at: string | null;
  cancelled_at: string | null;
};
type Account = { user_id: string; player_name: string; is_admin: boolean };
type Failure = { ok: false; status: number; error: string };

const COLUMNS = "id, player_name, created_at, expires_at, used_at, cancelled_at";
export const ADMIN_NEEDS_PASSWORD =
  "They can run the game, so a link can't log them in. If they're stuck, take co-host away, send the link, then give it back.";

export function hashInviteCode(code: string): string {
  return createHash("sha256").update(code).digest("hex");
}

export function inviteState(row: Pick<InviteRow, "used_at" | "cancelled_at" | "expires_at">, now: Date): InviteState {
  if (row.used_at) return "used";
  if (row.cancelled_at) return "cancelled";
  return Date.parse(row.expires_at) <= now.getTime() ? "expired" : "ready";
}

async function findAccount(sb: SupabaseClient, name: string): Promise<Account | null> {
  const { data, error } = await sb.from("users").select("user_id, player_name, is_admin").ilike("player_name", escapeIlike(name.trim())).maybeSingle();
  if (error) throw new Error(`looking up the account failed: ${error.message}`);
  return data as Account | null;
}

/** Make a link for a player. Any earlier one they haven't used stops working. */
export async function createInvite(
  sb: SupabaseClient,
  { playerName, createdBy, now }: { playerName: string; createdBy: string; now: Date },
): Promise<{ ok: true; code: string; playerName: string; hasAccount: boolean; expiresAt: string } | Failure> {
  const account = await findAccount(sb, playerName);
  if (account?.is_admin) return { ok: false, status: 400, error: ADMIN_NEEDS_PASSWORD };
  const name = account?.player_name ?? playerName.trim();

  const cancelled = await sb.from("player_invites").update({ cancelled_at: now.toISOString() })
    .ilike("player_name", escapeIlike(name)).is("used_at", null).is("cancelled_at", null);
  if (cancelled.error) throw new Error(`cancelling old links failed: ${cancelled.error.message}`);

  const code = randomBytes(16).toString("base64url");
  const expiresAt = new Date(now.getTime() + INVITE_DAYS * 86_400_000).toISOString();
  const { error } = await sb.from("player_invites").insert({
    token_hash: hashInviteCode(code), player_name: name, created_by: createdBy, created_at: now.toISOString(), expires_at: expiresAt,
  });
  if (error) throw new Error(`saving the link failed: ${error.message}`);
  return { ok: true, code, playerName: name, hasAccount: !!account, expiresAt };
}

/** Look at a link without using it up. WhatsApp opens links to draw a preview. */
export async function findInvite(sb: SupabaseClient, code: string): Promise<InviteRow | null> {
  if (!CODE.test(code)) return null;
  const { data, error } = await sb.from("player_invites").select(COLUMNS).eq("token_hash", hashInviteCode(code)).maybeSingle();
  if (error) throw new Error(`reading the link failed: ${error.message}`);
  return data as InviteRow | null;
}

/** The latest link each player's been sent that they haven't used, by lower-case name. */
export async function unusedInvites(sb: SupabaseClient): Promise<Map<string, InviteRow>> {
  const { data, error } = await sb.from("player_invites").select(COLUMNS).is("used_at", null).is("cancelled_at", null)
    .order("created_at", { ascending: true });
  if (error) throw new Error(`reading the links failed: ${error.message}`);
  return new Map((data as InviteRow[]).map((row) => [row.player_name.toLowerCase(), row]));
}

/** Put a link back if signing in failed after it was used up. */
export async function returnInvite(sb: SupabaseClient, id: string): Promise<void> {
  const { error } = await sb.from("player_invites").update({ used_at: null }).eq("id", id);
  if (error) console.error("[invites] couldn't put a link back", error.message);
}

/**
 * The sign-in address for a player, making their account if they haven't one.
 * `isNew` = they've never been in before, so they get the welcome.
 */
async function signInEmail(sb: SupabaseClient, name: string): Promise<{ email: string; isNew: boolean } | "admin"> {
  const account = await findAccount(sb, name);
  if (account?.is_admin) return "admin";
  if (account) {
    const { data, error } = await sb.auth.admin.getUserById(account.user_id);
    if (error || !data.user?.email) throw new Error(`no sign-in address: ${error?.message ?? "missing"}`);
    return { email: data.user.email, isNew: !data.user.last_sign_in_at };
  }
  const email = `${randomUUID()}@${NO_EMAIL_DOMAIN}`;
  const { error } = await sb.auth.admin.createUser({ email, email_confirm: true, user_metadata: { player_name: name } });
  if (error) throw new Error(`making the account failed: ${error.message}`);
  return { email, isNew: true };
}

/** A one-time code that logs this address in, for the server to use. Nothing's emailed. */
export async function signInCode(sb: SupabaseClient, email: string): Promise<string> {
  const { data, error } = await sb.auth.admin.generateLink({ type: "magiclink", email });
  const code = data?.properties?.hashed_token;
  if (error || !code) throw new Error(`no sign-in code: ${error?.message ?? "missing"}`);
  return code;
}

/** Put a new player on the roster, so the host can pick them for a game. */
async function addToRoster(sb: SupabaseClient, name: string): Promise<void> {
  const known = await sb.from("players").select("name").ilike("name", escapeIlike(name)).limit(1);
  const added = known.error || known.data.length > 0 ? known : await sb.from("players").insert({ name });
  // They're still in without it: the host can add them by hand.
  if (added.error) console.error("[invites] couldn't add to the roster", added.error.message);
}

/**
 * Use a link up. The update only matches a link that's still good, so two taps
 * at once can't both win. Returns a one-time code the route trades for a login.
 */
export async function playInvite(
  sb: SupabaseClient,
  code: string,
  now: Date,
): Promise<{ ok: true; id: string; playerName: string; isNew: boolean; tokenHash: string } | Failure> {
  const notFound: Failure = { ok: false, status: 404, error: deadInvite(null).text };
  if (!CODE.test(code)) return notFound;
  const at = now.toISOString();
  const { data, error } = await sb.from("player_invites").update({ used_at: at }).eq("token_hash", hashInviteCode(code))
    .is("used_at", null).is("cancelled_at", null).gt("expires_at", at).select("id, player_name").maybeSingle();
  if (error) throw new Error(`using the link failed: ${error.message}`);
  if (!data) {
    const row = await findInvite(sb, code);
    const state = row ? inviteState(row, now) : null;
    return state === null || state === "ready" ? notFound : { ok: false, status: 410, error: deadInvite(state).text };
  }

  const invite = data as { id: string; player_name: string };
  try {
    const who = await signInEmail(sb, invite.player_name);
    if (who === "admin") return { ok: false, status: 403, error: ADMIN_NEEDS_PASSWORD };
    const tokenHash = await signInCode(sb, who.email);
    if (who.isNew) await addToRoster(sb, invite.player_name);
    return { ok: true, id: invite.id, playerName: invite.player_name, isNew: who.isNew, tokenHash };
  } catch (err) {
    await returnInvite(sb, invite.id);
    throw err;
  }
}
