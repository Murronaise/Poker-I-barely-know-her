// Personal invites: the host sends a player a link, and turning their card over
// signs them in as themselves. Server only: every function here takes the
// service-role client, and player_invites is closed to everyone else.

import { createHash, randomBytes, randomUUID } from "node:crypto";
import type { SupabaseClient } from "@supabase/supabase-js";
import { deadInvite, type InviteState } from "@/lib/invite-words";
import { GROUP_ONE } from "@/lib/groups/wall";
import { hasNoRealEmail, NO_EMAIL_DOMAIN } from "@/lib/no-email";
import { escapeIlike } from "@/lib/sql-escape";

export const INVITE_DAYS = 7;
const CODE = /^[A-Za-z0-9_-]{22}$/;

export type InviteRow = {
  id: string;
  group_id: string;
  player_name: string;
  created_at: string;
  expires_at: string;
  used_at: string | null;
  cancelled_at: string | null;
};
type Account = { user_id: string; player_name: string; is_admin: boolean; /** Has a login, but isn't in the group just now. */ away?: true };
type Failure = { ok: false; status: number; error: string };

const COLUMNS = "id, group_id, player_name, created_at, expires_at, used_at, cancelled_at";
export const ADMIN_NEEDS_PASSWORD =
  "They can run the game, so a link can't log them in. If they're stuck, take co-host away, send the link, then give it back.";

/** A link logs in whoever holds it, so it can't be a way into a group its sender isn't in. */
export const HAS_OWN_LOGIN = "They already have a login of their own, so a link can't log them in. They can use Forgot password on the log-in page.";

/** Whether their login opens another group too. */
async function inAnotherGroup(sb: SupabaseClient, groupId: string, userId: string): Promise<boolean> {
  const { data, error } = await sb.from("group_members").select("id").eq("user_id", userId).neq("group_id", groupId).is("left_at", null).limit(1);
  if (error) throw new Error(`looking up their groups failed: ${error.message}`);
  return data.length > 0;
}

/**
 * Whether a link would let its holder into something that isn't the sender's to give. Toby knows his
 * players and can send them a way back in, as he always has. Any other group's host could be anybody,
 * so there a link only ever opens a login that a link made.
 */
async function isTheirOwn(sb: SupabaseClient, groupId: string, userId: string, email: string): Promise<boolean> {
  return (groupId !== GROUP_ONE && !hasNoRealEmail(email)) || (await inAnotherGroup(sb, groupId, userId));
}

export function hashInviteCode(code: string): string {
  return createHash("sha256").update(code).digest("hex");
}

export function inviteState(row: Pick<InviteRow, "used_at" | "cancelled_at" | "expires_at">, now: Date): InviteState {
  if (row.used_at) return "used";
  if (row.cancelled_at) return "cancelled";
  return Date.parse(row.expires_at) <= now.getTime() ? "expired" : "ready";
}

async function login(sb: SupabaseClient, userId: string): Promise<{ email: string; used: boolean }> {
  const { data, error } = await sb.auth.admin.getUserById(userId);
  if (error || !data.user?.email) throw new Error(`no sign-in address: ${error?.message ?? "missing"}`);
  return { email: data.user.email, used: !!data.user.last_sign_in_at };
}

async function makeLogin(sb: SupabaseClient, name: string, groupId: string = GROUP_ONE): Promise<{ email: string; userId: string | null; problem: string | null }> {
  const email = `${randomUUID()}@${NO_EMAIL_DOMAIN}`;
  const { data, error } = await sb.auth.admin.createUser({ email, email_confirm: true, user_metadata: { player_name: name, ...(groupId !== GROUP_ONE && { outside: "true" }) } });
  return { email, userId: data?.user?.id ?? null, problem: error?.message ?? null };
}

/**
 * The login a player's votes go under, making one if they haven't got one, so a
 * host can answer for them (null if it can't). Nobody's in it until they use a link of their own.
 */
export async function loginToAnswerFor(sb: SupabaseClient, name: string, logins: SupabaseClient | null = sb): Promise<{ userId: string; playerName: string } | null> {
  const account = await loginNamed(sb, name);
  if (account) return { userId: account.user_id, playerName: account.player_name };
  if (!logins) return null;
  const made = await makeLogin(logins, name);
  if (made.userId && !made.problem) return { userId: made.userId, playerName: name };
  // Names are only used once, so someone else may have made it a moment ago.
  const theirs = await loginNamed(sb, name);
  if (theirs) return { userId: theirs.user_id, playerName: theirs.player_name };
  throw new Error(`making the account failed: ${made.problem ?? "nothing came back"}`);
}

/** `sb` is a group's own client, so this is only ever somebody in it. */
async function loginNamed(sb: SupabaseClient, name: string): Promise<Account | null> {
  const { data, error } = await sb.from("users").select("user_id, player_name, is_admin").ilike("player_name", escapeIlike(name.trim())).maybeSingle();
  if (error) throw new Error(`looking up the account failed: ${error.message}`);
  return data as Account | null;
}

/** Whose login has this name in this group. `sb` can see everybody. */
async function findAccount(sb: SupabaseClient, groupId: string, name: string): Promise<Account | null> {
  const { data, error } = await sb.from("group_people").select("user_id, player_name, is_admin").eq("group_id", groupId).ilike("player_name", escapeIlike(name.trim())).maybeSingle();
  if (error) throw new Error(`looking up the account failed: ${error.message}`);
  if (data || groupId !== GROUP_ONE) return data as Account | null;
  // Somebody who's left Toby's group still has the login, and its name can't be used twice.
  // Logins made for other groups can have the same name, so they're passed over.
  const left = await sb.from("users").select("user_id, player_name").eq("outside", false).ilike("player_name", escapeIlike(name.trim())).maybeSingle();
  if (left.error) throw new Error(`looking up the account failed: ${left.error.message}`);
  return left.data ? { ...(left.data as { user_id: string; player_name: string }), is_admin: false, away: true } : null;
}

/** Put a login in the place with this name, or a new one. False if somebody's sitting there already. */
async function takeSeat(sb: SupabaseClient, groupId: string, name: string, userId: string): Promise<boolean> {
  const seat = { user_id: userId, left_at: null, joined_at: new Date().toISOString() };
  const sat = await sb.from("group_members").update(seat).eq("group_id", groupId).ilike("display_name", escapeIlike(name)).is("user_id", null).select("id");
  if (sat.error) throw new Error(`taking the seat failed: ${sat.error.message}`);
  if (sat.data.length === 0) {
    const { error } = await sb.from("group_members").insert({ group_id: groupId, display_name: name, user_id: userId });
    if (error?.code === "23505") return false;
    if (error) throw new Error(`taking the seat failed: ${error.message}`);
  }
  // If a host took them out before, sending a link is asking them back.
  const { error } = await sb.from("group_members").update({ removed_user: null }).eq("group_id", groupId).eq("removed_user", userId);
  if (error) console.error("[invites] couldn't note that they're back", error.message);
  return true;
}

/** Make a link for a player. Any earlier one they haven't used stops working. */
export async function createInvite(
  sb: SupabaseClient,
  { groupId, playerName, createdBy, now }: { groupId: string; playerName: string; createdBy: string; now: Date },
): Promise<{ ok: true; code: string; playerName: string; hasAccount: boolean; expiresAt: string } | Failure> {
  const account = await findAccount(sb, groupId, playerName);
  if (account?.is_admin) return { ok: false, status: 400, error: ADMIN_NEEDS_PASSWORD };
  const known = account && (await login(sb, account.user_id));
  if (known && (await isTheirOwn(sb, groupId, account.user_id, known.email))) return { ok: false, status: 400, error: HAS_OWN_LOGIN };
  const name = account?.player_name ?? playerName.trim();
  // A login nobody's used yet is as good as none: this is still their first way in.
  const hasAccount = known?.used === true;

  const cancelled = await sb.from("player_invites").update({ cancelled_at: now.toISOString() }).eq("group_id", groupId)
    .ilike("player_name", escapeIlike(name)).is("used_at", null).is("cancelled_at", null);
  if (cancelled.error) throw new Error(`cancelling old links failed: ${cancelled.error.message}`);

  const code = randomBytes(16).toString("base64url");
  const expiresAt = new Date(now.getTime() + INVITE_DAYS * 86_400_000).toISOString();
  const { error } = await sb.from("player_invites").insert({
    group_id: groupId, token_hash: hashInviteCode(code), player_name: name, created_by: createdBy, created_at: now.toISOString(), expires_at: expiresAt,
  });
  if (error) throw new Error(`saving the link failed: ${error.message}`);
  return { ok: true, code, playerName: name, hasAccount, expiresAt };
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
async function signInEmail(sb: SupabaseClient, groupId: string, name: string): Promise<{ email: string; isNew: boolean } | "admin" | "elsewhere"> {
  const account = await findAccount(sb, groupId, name);
  if (account?.is_admin) return "admin";
  // They may have joined one since the link was made.
  if (account) {
    const { email, used } = await login(sb, account.user_id);
    if (await isTheirOwn(sb, groupId, account.user_id, email)) return "elsewhere";
    if (account.away && !(await takeSeat(sb, groupId, name, account.user_id))) return "elsewhere";
    return { email, isNew: !used };
  }
  const { email, userId, problem } = await makeLogin(sb, name, groupId);
  if (problem || !userId) throw new Error(`making the account failed: ${problem ?? "nothing came back"}`);
  // A login made for Toby's group is put in it by the database.
  if (groupId !== GROUP_ONE) {
    const seated = await takeSeat(sb, groupId, name, userId).catch((err) => err as Error);
    if (seated !== true) {
      // Nobody could ever get into it, so it isn't left lying about.
      const { error } = await sb.auth.admin.deleteUser(userId);
      if (error) console.error("[invites] couldn't take an unused login away", error.message);
      if (seated === false) return "elsewhere";
      throw seated;
    }
  }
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
): Promise<{ ok: true; id: string; groupId: string; playerName: string; isNew: boolean; tokenHash: string } | Failure> {
  const notFound: Failure = { ok: false, status: 404, error: deadInvite(null).text };
  if (!CODE.test(code)) return notFound;
  const at = now.toISOString();
  const { data, error } = await sb.from("player_invites").update({ used_at: at }).eq("token_hash", hashInviteCode(code))
    .is("used_at", null).is("cancelled_at", null).gt("expires_at", at).select("id, group_id, player_name").maybeSingle();
  if (error) throw new Error(`using the link failed: ${error.message}`);
  if (!data) {
    const row = await findInvite(sb, code);
    const state = row ? inviteState(row, now) : null;
    return state === null || state === "ready" ? notFound : { ok: false, status: 410, error: deadInvite(state).text };
  }

  const invite = data as { id: string; group_id: string; player_name: string };
  try {
    const who = await signInEmail(sb, invite.group_id, invite.player_name);
    if (who === "admin") return { ok: false, status: 403, error: ADMIN_NEEDS_PASSWORD };
    if (who === "elsewhere") return { ok: false, status: 403, error: "You already have a login of your own. Log in with your email and password." };
    const tokenHash = await signInCode(sb, who.email);
    if (who.isNew && invite.group_id === GROUP_ONE) await addToRoster(sb, invite.player_name);
    return { ok: true, id: invite.id, groupId: invite.group_id, playerName: invite.player_name, isNew: who.isNew, tokenHash };
  } catch (err) {
    await returnInvite(sb, invite.id);
    throw err;
  }
}
