// Reading and doing the things that are about more than one group, or come
// before you're in one: starting, the door, joining, and which groups are yours.
// It sees every group, so nothing here takes anybody's word for who they are:
// `userId` always comes from the login (requireLogin).
//
// SERVER ONLY.

import { NextResponse } from "next/server";
import { revalidateTag } from "next/cache";
import { PHOTO_BUCKET, smallPath } from "../night-photos";
import { sendPushToUsers } from "../push";
import { claimPushSend } from "../push-sends";
import { NEXT_GAME_TAG, SHARED_DATA_TAG } from "../shared-data-tag";
import { createSupabaseServerClient } from "../supabase/server";
import { createSupabaseServiceClient } from "../supabase/service";
import { inGroup } from "./address";
import { whyNot, type Start } from "./joining";
import { lookOf, type Look } from "./look";
import { createGroupClient, GROUP_ONE } from "./service";
import { settingsFrom, type Weeks } from "./settings";
import { GROUP_SETTINGS_TAG } from "./settings-db";
import { ownsTheApp } from "./who";

const HEADERS = { "Cache-Control": "no-store" };
export const say = (body: object, status = 200) => NextResponse.json(body, { status, headers: HEADERS });
export const sayNo = (no: string) => {
  const [status, error] = whyNot(no);
  return say({ ok: false, no, error }, status);
};
export const failed = (what: string, err: unknown) => {
  console.error(`[groups] ${what} failed`, err);
  return say({ ok: false, error: "That didn't work. Try again in a minute." }, 500);
};

/** Who's logged in, for the things you can do before you're in a group. Other sites can't send JSON without asking first. */
export async function requireLogin(req?: Request): Promise<{ userId: string; no?: undefined } | { no: NextResponse }> {
  if (req && !req.headers.get("content-type")?.startsWith("application/json")) return { no: say({ ok: false, error: "That didn't work." }, 415) };
  const { data } = await (await createSupabaseServerClient()).auth.getUser();
  return data.user ? { userId: data.user.id } : { no: say({ ok: false, error: "Log in first." }, 401) };
}

/** Toby's group has no code in its addresses. */
export const codeFor = (groupId: string, link: string): string | null => (groupId === GROUP_ONE ? null : link);

/** Who's in the group has changed, and most pages show it. */
export function peopleChanged() {
  for (const tag of [GROUP_SETTINGS_TAG, SHARED_DATA_TAG, NEXT_GAME_TAG]) revalidateTag(tag, { expire: 0 });
}

export type Answer = { no?: string; [k: string]: unknown };
async function ask(fn: string, args: object): Promise<Answer> {
  const { data, error } = await createSupabaseServiceClient().rpc(fn, args);
  if (error) throw error;
  return data as Answer;
}

export const startGroup = (userId: string, s: Start) =>
  ask("start_group", { p_user: userId, p_code: s.code ?? "", p_name: s.name, p_colour: s.look.colour, p_emblem: s.look.emblem, p_settings: s.settings, p_host: s.host, p_players: s.players });

export const joinGroup = (userId: string, code: string, memberId: string | null, name: string | null) =>
  ask("join_group", { p_code: code, p_user: userId, p_member: memberId, p_name: name });

export type AtTheDoor = Look & {
  name: string;
  host: string;
  /** When they play. Where, and for how much, are for people who are in. */
  days: number[];
  weeks: Weeks;
  closing: boolean;
  names: { id: string; name: string; taken: boolean; played: boolean }[];
};

/** What the link shows somebody who isn't in yet. Null if it doesn't open anything. */
export async function atTheDoor(code: string): Promise<(AtTheDoor & { id: string }) | null> {
  const raw = (await ask("at_the_door", { p_code: code })) as unknown as { id: string; name: string; colour: string; emblem: string; settings: unknown; closing: boolean; host: string | null; names: AtTheDoor["names"] } | null;
  if (!raw) return null;
  const host = raw.host ?? "The host";
  const { days, weeks } = settingsFrom(raw.settings, []);
  return { id: raw.id, name: raw.name, host, days, weeks, closing: raw.closing, names: raw.names.map(({ id, name, taken, played }) => ({ id, name, taken, played })), ...lookOf(raw) };
}

export type MyGroup = Look & { code: string | null; name: string; me: string; role: "host" | "cohost" | "player"; voteWaiting: boolean; askedToHost: { by: string; money: boolean } | null; closes: string | null;
  host: string;
  /** Somebody's asked to take over from a host who's gone quiet. */
  claim: { by: string; mine: boolean; on: string } | null;
  /** You could be the one to ask. */
  canClaim: boolean };

export const CLAIM_DAYS = 14;
/** "7 January" */
export const dayOf = (d: Date) => d.toLocaleDateString("en-GB", { day: "numeric", month: "long", timeZone: "Europe/London" });

/** Every group somebody's in. The one they joined first comes first. */
export async function groupsOf(userId: string): Promise<MyGroup[]> {
  const sb = createSupabaseServiceClient();
  const { data: mine, error } = await sb.from("group_members").select("id, group_id, display_name, role").eq("user_id", userId).is("left_at", null).order("joined_at");
  if (error) throw error;
  if (mine.length === 0) return [];
  const ids = mine.map((m) => m.group_id as string);
  const [groups, polls, votes] = await Promise.all([
    sb.from("groups").select("id, name, link_code, colour, emblem, closes_at, next_host, next_host_gets_money, claim_by, claim_at").in("id", ids),
    sb.from("polls").select("id, group_id").eq("status", "open").in("group_id", ids),
    sb.from("rsvps").select("poll_id").eq("user_id", userId).in("group_id", ids).order("created_at", { ascending: false }).limit(200),
  ]);
  const wrong = groups.error ?? polls.error ?? votes.error;
  if (wrong) throw wrong;
  const [runs, askers] = await Promise.all([
    sb.from("group_members").select("group_id, display_name, role, user_id").in("role", ["host", "cohost"]).is("left_at", null).in("group_id", ids),
    sb.from("group_members").select("id, display_name").in("id", groups.data!.flatMap((g) => (g.claim_by ? [g.claim_by as string] : []))),
  ]);
  if (runs.error ?? askers.error) throw runs.error ?? askers.error;
  const hosts = new Map(runs.data!.filter((r) => r.role === "host").map((r) => [r.group_id as string, r.display_name as string]));
  const voted = new Set((votes.data ?? []).map((v) => v.poll_id));
  return mine.flatMap((m) => {
    const g = groups.data!.find((x) => x.id === m.group_id);
    if (!g) return [];
    return [{
      code: codeFor(g.id, g.link_code), name: g.name, me: m.display_name, role: m.role, ...lookOf(g), closes: g.closes_at, askedToHost: g.next_host === m.id ? { by: hosts.get(g.id) ?? "The host", money: g.next_host_gets_money === true } : null,
      host: hosts.get(g.id) ?? "The host",
      claim: g.claim_at ? { by: askers.data!.find((a) => a.id === g.claim_by)?.display_name ?? "Somebody", mine: g.claim_by === m.id, on: new Date(Date.parse(g.claim_at) + CLAIM_DAYS * 86_400_000).toISOString() } : null,
      canClaim: g.id !== GROUP_ONE && !g.closes_at && !g.claim_at && (m.role === "cohost" || (m.role === "player" && !runs.data!.some((r) => r.group_id === g.id && r.role === "cohost" && r.user_id))),
      voteWaiting: (polls.data ?? []).some((p) => p.group_id === g.id && !voted.has(p.id)),
    }];
  });
}

/** Where to send somebody who's in already. */
export async function placeIn(userId: string, groupId: string): Promise<{ code: string | null } | null> {
  const sb = createSupabaseServiceClient();
  const { data, error } = await sb.from("group_members").select("id").eq("group_id", groupId).eq("user_id", userId).is("left_at", null).maybeSingle();
  if (error) throw error;
  if (!data) return null;
  const { data: g, error: gone } = await sb.from("groups").select("link_code").eq("id", groupId).single();
  if (gone) throw gone;
  return { code: codeFor(groupId, g.link_code) };
}

/** Somebody's still waiting to hear, about this group. */
export async function waitingOn(userId: string, groupId: string): Promise<{ name: string; refused: boolean } | null> {
  const sb = createSupabaseServiceClient();
  const { data, error } = await sb.from("join_requests").select("member_id, refused").eq("group_id", groupId).eq("user_id", userId).maybeSingle();
  if (error) throw error;
  if (!data) return null;
  const { data: m, error: gone } = await sb.from("group_members").select("display_name").eq("id", data.member_id).maybeSingle();
  if (gone) throw gone;
  return m ? { name: m.display_name, refused: data.refused } : null;
}

const HOUR = 3_600_000;
/** "Send a nudge": once an hour at most, and only one of two taps counts. */
export async function nudgeHosts(userId: string, groupId: string): Promise<boolean> {
  const { data, error } = await createSupabaseServiceClient().from("join_requests").update({ nudged_at: new Date().toISOString() })
    .eq("group_id", groupId).eq("user_id", userId).eq("refused", false).or(`nudged_at.is.null,nudged_at.lt.${new Date(Date.now() - HOUR).toISOString()}`).select("id");
  if (error) throw error;
  return data.length > 0;
}

export type Asking = { id: string; memberId: string; name: string; email: string; at: string; nights: number };

/** Who's waiting to be let in, for that group's hosts. Their email's how a host can tell it's them. */
export async function askingToJoin(groupId: string): Promise<Asking[]> {
  const group = createGroupClient(groupId);
  const { data: asks, error } = await group.from("join_requests").select("id, user_id, member_id, created_at").eq("refused", false).order("created_at");
  if (error) throw error;
  if (asks.length === 0) return [];
  const members = asks.map((a) => a.member_id as string);
  const [people, names, nights] = await Promise.all([
    createSupabaseServiceClient().from("users").select("user_id, email").in("user_id", asks.map((a) => a.user_id)),
    group.from("group_members").select("id, display_name").in("id", members),
    group.from("game_players").select("member_id, game_id").in("member_id", members),
  ]);
  const wrong = people.error ?? names.error ?? nights.error;
  if (wrong) throw wrong;
  return asks.map((a) => ({
    id: a.id, memberId: a.member_id, at: a.created_at,
    name: names.data!.find((n) => n.id === a.member_id)?.display_name ?? "",
    email: people.data!.find((p) => p.user_id === a.user_id)?.email ?? "",
    nights: new Set(nights.data!.filter((n) => n.member_id === a.member_id).map((n) => n.game_id)).size,
  }));
}

/** Tell some of a group's people something. Never stops what it's about. */
export async function tell(groupId: string, who: string[] | "hosts" | "everyone", message: { title: string; body: string; path: string; tag?: string }, except?: string) {
  try {
    const sb = createGroupClient(groupId);
    const [{ data: group }, { data: members }] = await Promise.all([
      sb.from("groups").select("link_code").eq("id", groupId).maybeSingle(),
      sb.from("group_members").select("user_id, role").is("left_at", null),
    ]);
    if (!group) return;
    const all = (members ?? []).filter((m) => m.user_id && m.user_id !== except);
    const ids = Array.isArray(who) ? who : all.filter((m) => who === "everyone" || m.role !== "player").map((m) => m.user_id as string);
    if (ids.length === 0) return;
    const url = inGroup(codeFor(groupId, group.link_code), message.path);
    await sendPushToUsers(ids, { title: message.title, body: message.body, url, webUrl: url, tag: message.tag }, sb);
  } catch (err) {
    console.error("[groups] couldn't send an alert", err);
  }
}

// ---- Codes that let somebody start a group (the app's owner gives them out) ----

export type StartCode = { code: string; note: string | null; made_at: string; used_at: string | null };
export async function startCodes(): Promise<StartCode[]> {
  const { data, error } = await createSupabaseServiceClient().from("start_codes").select("code, note, made_at, used_at").order("made_at", { ascending: false }).limit(50);
  if (error) throw error;
  return data as StartCode[];
}
export async function makeStartCode(note: string | null): Promise<StartCode> {
  const { data, error } = await createSupabaseServiceClient().from("start_codes").insert({ note }).select("code, note, made_at, used_at").single();
  if (error) throw error;
  return data as StartCode;
}

/** The timed job: takes away every group whose week is up. Photos first, while there's still a list of them. */
export async function removeClosedGroups(now = new Date()): Promise<number> {
  const sb = createSupabaseServiceClient();
  const { data: due, error } = await sb.from("groups").select("id").neq("id", GROUP_ONE).lte("closes_at", now.toISOString());
  if (error) throw error;
  let gone = 0;
  let stuckOn: unknown = null;
  for (const { id } of due) try {
    const group = createGroupClient(id);
    for (;;) {
      const { data: photos, error: unread } = await group.from("game_photos").select("id, storage_path").limit(100);
      if (unread) throw unread;
      if (photos.length === 0) break;
      const { error: stuck } = await group.storage.from(PHOTO_BUCKET).remove(photos.flatMap((p) => [p.storage_path, smallPath(p.storage_path)]));
      if (stuck) throw stuck;
      const { error: kept } = await group.from("game_photos").delete().in("id", photos.map((p) => p.id));
      if (kept) throw kept;
    }
    const { data: removed, error: failedTo } = await sb.rpc("remove_closed_group", { p_group: id });
    if (failedTo) throw failedTo;
    if (removed) gone++;
  } catch (err) {
    // The next one still goes. This one's tried again tomorrow.
    console.error(`[closed-groups] ${id} is still here`, err);
    stuckOn = err;
  }
  if (gone > 0) peopleChanged();
  if (stuckOn) throw stuckOn;
  return gone;
}

/** The timed job: a host who's been asked if they're still here gets one more nudge, then the group changes hands. */
export async function handOverGroups(now = new Date()): Promise<number> {
  const sb = createSupabaseServiceClient();
  const { data: asked, error } = await sb.from("groups").select("id, name, claim_at").not("claim_at", "is", null).is("closes_at", null);
  if (error) throw error;
  let changed = 0;
  let stuckOn: unknown = null;
  for (const g of asked) try {
    const days = (now.getTime() - Date.parse(g.claim_at)) / 86_400_000;
    if (days >= CLAIM_DAYS) {
      const { data, error: failedTo } = await sb.rpc("take_over_group", { p_group: g.id });
      if (failedTo) throw failedTo;
      const done = data as Answer;
      if (done.no) continue;
      changed++;
      await tell(g.id, "everyone", { title: `${done.name} hosts ${g.name} now`, body: done.old ? `${done.old} didn't answer, so it's changed hands. The money's still with whoever held it.` : "The money's still with whoever held it.", path: "/", tag: "host-claim" });
    } else if (days >= CLAIM_DAYS - 3) {
      const group = createGroupClient(g.id);
      const { data: host, error: unread } = await group.from("group_members").select("user_id").eq("role", "host").is("left_at", null).maybeSingle();
      if (unread) throw unread;
      if (!host?.user_id || (await claimPushSend(group, "host-claim", g.claim_at)).status !== "claimed") continue;
      await tell(g.id, [host.user_id], { title: `Are you still hosting ${g.name}?`, body: `If you don't answer by ${dayOf(new Date(Date.parse(g.claim_at) + CLAIM_DAYS * 86_400_000))}, it changes hands.`, path: "/", tag: "host-claim" });
    }
  } catch (err) {
    // The next one still goes. This one's tried again tomorrow.
    console.error(`[closed-groups] couldn't see to ${g.id}`, err);
    stuckOn = err;
  }
  if (changed > 0) peopleChanged();
  if (stuckOn) throw stuckOn;
  return changed;
}

/** The same letters, and as hard to guess, as new_join_code() in the database. */
export function newJoinCode(): string {
  const letters = "23456789ABCDEFGHJKMNPQRSTVWXYZ";
  let code = "";
  while (code.length < 8) for (const b of crypto.getRandomValues(new Uint8Array(16))) if (b < 240 && code.length < 8) code += letters[b % 30];
  return code;
}

/** Whether a code for starting a group still works. */
export async function startCodeWorks(code: string): Promise<boolean> {
  const { data, error } = await createSupabaseServiceClient().from("start_codes").select("code").eq("code", code).is("used_at", null).maybeSingle();
  if (error) throw error;
  return !!data;
}

/** For the pages that come before a group: who's here, if anybody. */
export async function whoIsAsking(): Promise<{ userId: string; name: string; owner: boolean } | null> {
  const { data } = await (await createSupabaseServerClient()).auth.getUser();
  if (!data.user) return null;
  const [person, owner] = await Promise.all([
    createSupabaseServiceClient().from("users").select("player_name").eq("user_id", data.user.id).maybeSingle(),
    ownsTheApp(data.user.id),
  ]);
  if (person.error) throw person.error;
  const name = (person.data?.player_name as string | undefined) ?? "";
  // The name a login's given when it hasn't one yet isn't one to offer back.
  return { userId: data.user.id, name: /^Player-[0-9a-f]{8}$/.test(name) ? "" : name, owner };
}
