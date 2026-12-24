import { describe, expect, it } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import { inviteMessage, inviteNote } from "./invite-words";
import { ADMIN_NEEDS_PASSWORD, createInvite, HAS_OWN_LOGIN, findInvite, inviteState, loginToAnswerFor, playInvite, unusedInvites } from "./invites";
import { GROUP_ONE } from "./groups/wall";
import { hasNoRealEmail } from "./no-email";

type Row = Record<string, unknown>;
const NOW = new Date("2026-12-22T12:00:00Z");
const later = (days: number, ms = 0) => new Date(NOW.getTime() + days * 86_400_000 + ms);

// Just enough of Supabase for invites.ts: filters, one update at a time, and the
// account calls. `users` rows stand in for both accounts and profiles.
function makeDb(users: Row[] = [], opts: { signInFails?: boolean } = {}) {
  users.forEach((u) => (u.outside ??= false));
  const tables: Record<string, Row[]> = { users, player_invites: [], players: [{ name: "Jake" }], group_members: [] };
  // Everybody in `users` is in Toby's group, unless they came in through another. The rest is in group_members.
  const people = () => [
    ...users.filter((u) => !u.outside && !u.away).map((u) => ({ ...u, group_id: GROUP_ONE })),
    ...tables.group_members.filter((m) => m.user_id && !m.left_at && m.group_id !== GROUP_ONE).map((m) => ({ user_id: m.user_id, group_id: m.group_id, player_name: m.display_name, is_admin: (m.role ?? "player") !== "player" })),
  ];
  const from = (table: string) => {
    const rowsOf = () => (table === "group_people" ? people() : tables[table]) as Row[];
    const tests: ((r: Row) => boolean)[] = [];
    let patch: Row | null = null;
    const run = () => {
      const hit = rowsOf().filter((r) => tests.every((t) => t(r)));
      if (patch) hit.forEach((r) => Object.assign(r, patch));
      return hit.map((r) => ({ ...r }));
    };
    const q = {
      select: () => q,
      update: (p: Row) => ((patch = p), q),
      eq: (k: string, v: unknown) => (tests.push((r) => r[k] === v), q),
      neq: (k: string, v: unknown) => (tests.push((r) => r[k] !== v), q),
      is: (k: string, v: null) => (tests.push((r) => (r[k] ?? null) === v), q),
      gt: (k: string, v: string) => (tests.push((r) => String(r[k]) > v), q),
      ilike: (k: string, v: string) => (tests.push((r) => String(r[k]).toLowerCase() === v.replace(/\\(.)/g, "$1").toLowerCase()), q),
      insert: async (r: Row) => table === "group_members" && tables[table].some((m) => m.group_id === r.group_id && String(m.display_name).toLowerCase() === String(r.display_name).toLowerCase()) ? { error: { code: "23505", message: "taken" } } : (tables[table].push({ id: `i${tables[table].length + 1}`, used_at: null, cancelled_at: null, ...r }), { error: null }),
      order: () => q,
      limit: () => q,
      maybeSingle: async () => ({ data: run()[0] ?? null, error: null }),
      then: (ok: (v: unknown) => unknown) => Promise.resolve({ data: run(), error: null }).then(ok),
    };
    return q;
  };
  const admin = {
    getUserById: async (id: string) => ({ data: { user: users.find((u) => u.user_id === id) ?? null }, error: null }),
    createUser: async (u: { email: string; user_metadata: { player_name: string; outside?: string } }) => {
      const name = u.user_metadata.player_name, outside = u.user_metadata.outside === "true";
      if (!outside && users.some((x) => !x.outside && String(x.player_name).toLowerCase() === name.toLowerCase())) return { data: { user: null }, error: { message: "taken" } };
      users.push({ user_id: `u${users.length + 1}`, email: u.email, player_name: name, is_admin: false, outside });
      return { data: { user: { id: `u${users.length}` } }, error: null };
    },
    deleteUser: async (id: string) => (users.splice(users.findIndex((u) => u.user_id === id), 1), { error: null }),
    generateLink: async ({ email }: { email: string }) =>
      opts.signInFails ? { data: null, error: { message: "down" } } : { data: { properties: { hashed_token: `login:${email}` } }, error: null },
  };
  return { sb: { from, auth: { admin } } as unknown as SupabaseClient, tables };
}
const send = async (sb: SupabaseClient, playerName = "Jake", now = NOW) => {
  const made = await createInvite(sb, { groupId: GROUP_ONE, playerName, createdBy: "toby", now });
  if (!made.ok) throw new Error(made.error);
  return made;
};

describe("sending a link", () => {
  it("never stores the code itself", async () => {
    const { sb, tables } = makeDb();
    const { code } = await send(sb);
    expect(code).toHaveLength(22);
    expect(JSON.stringify(tables.player_invites)).not.toContain(code);
  });
  it("stops the last one working", async () => {
    const { sb } = makeDb();
    const first = await send(sb);
    const second = await send(sb, "jake");
    expect(await playInvite(sb, first.code, NOW)).toMatchObject({ ok: false, status: 410 });
    expect(await playInvite(sb, second.code, NOW)).toMatchObject({ ok: true });
  });
  it("can't be a way into another group", async () => {
    const { sb, tables } = makeDb([{ user_id: "c", player_name: "Connor", is_admin: false, email: "c@x.y", last_sign_in_at: "2026-12-01" }]);
    tables.group_members.push({ id: "m1", user_id: "c", group_id: GROUP_ONE, left_at: null });
    const { code } = await send(sb, "Connor");
    // They've started a group of their own since.
    tables.group_members.push({ id: "m2", user_id: "c", group_id: "hilltop", left_at: null });
    expect(await playInvite(sb, code, NOW)).toMatchObject({ ok: false, status: 403 });
    expect(await createInvite(sb, { groupId: GROUP_ONE, playerName: "Connor", createdBy: "toby", now: NOW })).toMatchObject({ ok: false, error: HAS_OWN_LOGIN });
    tables.group_members[1].left_at = "2026-12-20";
    expect(await playInvite(sb, (await send(sb, "Connor")).code, NOW)).toMatchObject({ ok: true });
  });
  it("won't make one for an admin", async () => {
    const { sb, tables } = makeDb([{ user_id: "t", player_name: "Toby", is_admin: true, email: "t@x.y" }]);
    expect(await createInvite(sb, { groupId: GROUP_ONE, playerName: "toby", createdBy: "t", now: NOW })).toMatchObject({ ok: false, error: ADMIN_NEEDS_PASSWORD });
    expect(tables.player_invites).toHaveLength(0);
  });
});

describe("a link into any other group", () => {
  const B = "hilltop";
  const seat = (display_name: string, user_id: string | null = null, more: Row = {}) => ({ id: `s-${display_name}`, group_id: B, display_name, user_id, role: "player", left_at: null, ...more });
  const sendB = (sb: SupabaseClient, playerName: string) => createInvite(sb, { groupId: B, playerName, createdBy: "marcus", now: NOW });
  const codeB = async (sb: SupabaseClient, playerName: string) => {
    const made = await sendB(sb, playerName);
    if (!made.ok) throw new Error(made.error);
    return made.code;
  };

  it("gives them the name that's waiting, and nothing in Toby's", async () => {
    const { sb, tables } = makeDb();
    tables.group_members.push(seat("Vic", null, { left_at: "2026-10-01" }));
    expect(await playInvite(sb, await codeB(sb, "Vic"), NOW)).toMatchObject({ ok: true, groupId: B, isNew: true });
    expect(tables.users).toMatchObject([{ player_name: "Vic", outside: true }]);
    expect(tables.group_members).toMatchObject([{ display_name: "Vic", user_id: tables.users[0].user_id, left_at: null }]);
    expect(tables.players).toHaveLength(1);
  });
  it("can have the same name as somebody in Toby's, without being them", async () => {
    const { sb, tables } = makeDb([{ user_id: "t", player_name: "Tom", is_admin: false, email: "tom@x.y", last_sign_in_at: "2026-01-01" }]);
    const played = await playInvite(sb, await codeB(sb, "Tom"), NOW);
    expect(played).toMatchObject({ ok: true, isNew: true });
    expect(played).not.toMatchObject({ tokenHash: "login:tom@x.y" });
    expect(tables.group_members).toHaveLength(1);
  });
  it("never opens a login somebody made for themselves, whenever they made it", async () => {
    const { sb, tables } = makeDb([{ user_id: "d", player_name: "Dana", is_admin: false, outside: true, email: "dana@x.y", last_sign_in_at: "2026-01-01" }]);
    tables.group_members.push(seat("Dana", "d"));
    expect(await sendB(sb, "Dana")).toMatchObject({ ok: false, error: HAS_OWN_LOGIN });
    // Sent before they joined by themselves.
    tables.group_members[0].user_id = null;
    const code = await codeB(sb, "Dana");
    tables.group_members[0].user_id = "d";
    expect(await playInvite(sb, code, NOW)).toMatchObject({ ok: false, status: 403 });
  });
  it("lets them back in to a login a link made, on a new phone", async () => {
    const { sb, tables } = makeDb();
    const first = await playInvite(sb, await codeB(sb, "Vic"), NOW);
    tables.users[0].last_sign_in_at = "2026-12-22";
    expect(await playInvite(sb, await codeB(sb, "vic"), NOW)).toMatchObject({ ok: true, isNew: false, tokenHash: (first as { tokenHash: string }).tokenHash });
    expect(tables.users).toHaveLength(1);
  });
  it("isn't for a host, or a co-host", async () => {
    const { sb, tables } = makeDb();
    tables.group_members.push(seat("Priya", "p", { role: "cohost" }));
    expect(await sendB(sb, "Priya")).toMatchObject({ ok: false, error: ADMIN_NEEDS_PASSWORD });
  });
  it("leaves the other group's link for the same name alone", async () => {
    const { sb } = makeDb();
    const ours = await send(sb, "Jake");
    const theirs = await codeB(sb, "Jake");
    expect(await playInvite(sb, ours.code, NOW)).toMatchObject({ ok: true, groupId: GROUP_ONE });
    expect(await playInvite(sb, theirs, NOW)).toMatchObject({ ok: true, groupId: B });
  });
  it("takes the new login away again if somebody sat down first", async () => {
    const { sb, tables } = makeDb();
    const code = await codeB(sb, "Vic");
    const real = sb.auth.admin.createUser;
    sb.auth.admin.createUser = async (u) => {
      const made = await real(u);
      tables.group_members.push(seat("Vic", "quicker"));
      return made;
    };
    expect(await playInvite(sb, code, NOW)).toMatchObject({ ok: false, status: 403 });
    expect(tables.users).toHaveLength(0);
    expect(tables.group_members).toMatchObject([{ user_id: "quicker" }]);
  });
  it("brings back somebody who was taken out", async () => {
    const { sb, tables } = makeDb();
    await playInvite(sb, await codeB(sb, "Vic"), NOW);
    Object.assign(tables.group_members[0], { removed_user: tables.group_members[0].user_id, user_id: null, left_at: "2026-12-20" });
    expect(await playInvite(sb, await codeB(sb, "Vic"), NOW)).toMatchObject({ ok: true });
  });
});

it("Toby can still send somebody who's left his group a way back in", async () => {
  const { sb, tables } = makeDb([{ user_id: "k", player_name: "Kai", is_admin: false, away: true, email: "kai@x.y", last_sign_in_at: "2026-01-01" }]);
  tables.group_members.push({ id: "m", group_id: GROUP_ONE, display_name: "Kai", user_id: null, left_at: "2026-12-01" });
  expect(await playInvite(sb, (await send(sb, "Kai")).code, NOW)).toMatchObject({ ok: true, tokenHash: "login:kai@x.y" });
  expect(tables.group_members).toMatchObject([{ user_id: "k", left_at: null }]);
});

describe("a login made so a host could answer for them", () => {
  it("is made once, even by two hosts at the same moment", async () => {
    const { sb, tables } = makeDb();
    const both = await Promise.all([loginToAnswerFor(sb, "Jake"), loginToAnswerFor(sb, "jake")]);
    expect(both).toEqual([{ userId: "u1", playerName: "Jake" }, { userId: "u1", playerName: "Jake" }]);
    expect(tables.users).toHaveLength(1);
    expect(hasNoRealEmail(String(tables.users[0].email))).toBe(true);
  });
  it("still counts as their first time in when they use their link", async () => {
    const { sb } = makeDb();
    await loginToAnswerFor(sb, "Jake");
    const made = await send(sb);
    expect(made.hasAccount).toBe(false);
    expect(await playInvite(sb, made.code, NOW)).toMatchObject({ ok: true, playerName: "Jake", isNew: true });
  });
  it("is the one they already have, if they're on the app", async () => {
    const { sb, tables } = makeDb([{ user_id: "k", player_name: "Kai", is_admin: false, email: "kai@x.y", last_sign_in_at: "2026-01-01" }]);
    expect(await loginToAnswerFor(sb, "kai")).toEqual({ userId: "k", playerName: "Kai" });
    expect((await send(sb, "Kai")).hasAccount).toBe(true);
    expect(tables.users).toHaveLength(1);
  });
});

describe("turning the card over", () => {
  it("makes their account, under the name on the card", async () => {
    const { sb, tables } = makeDb();
    const { code } = await send(sb);
    expect(await playInvite(sb, code, NOW)).toMatchObject({ ok: true, playerName: "Jake", isNew: true });
    expect(tables.users).toHaveLength(1);
    expect(tables.users[0]).toMatchObject({ player_name: "Jake", is_admin: false });
    expect(hasNoRealEmail(String(tables.users[0].email))).toBe(true);
  });
  it("puts someone new on the roster, once", async () => {
    const { sb, tables } = makeDb();
    for (const name of ["Sam", "jake"]) await playInvite(sb, (await send(sb, name)).code, NOW);
    expect(tables.players.map((p) => p.name)).toEqual(["Jake", "Sam"]);
  });
  it("uses the account they already have", async () => {
    const { sb, tables } = makeDb([{ user_id: "k", player_name: "Kai", is_admin: false, email: "kai@x.y", last_sign_in_at: "2026-01-01" }]);
    const { code } = await send(sb, "kai");
    expect(await playInvite(sb, code, NOW)).toMatchObject({ ok: true, playerName: "Kai", isNew: false, tokenHash: "login:kai@x.y" });
    expect(tables.users).toHaveLength(1);
  });
  it("still welcomes them if the first try made the account but couldn't sign them in", async () => {
    const users: Row[] = [];
    const down = makeDb(users, { signInFails: true });
    const { code } = await send(down.sb);
    await expect(playInvite(down.sb, code, NOW)).rejects.toThrow();
    const up = makeDb(users);
    up.tables.player_invites = down.tables.player_invites;
    expect(await playInvite(up.sb, code, NOW)).toMatchObject({ ok: true, isNew: true });
    expect(users).toHaveLength(1);
  });
  it("only works once, even with two taps at the same moment", async () => {
    const { sb } = makeDb();
    const { code } = await send(sb);
    const both = await Promise.all([playInvite(sb, code, NOW), playInvite(sb, code, NOW)]);
    expect(both.filter((r) => r.ok)).toHaveLength(1);
  });
  it("isn't used up by looking at it", async () => {
    const { sb } = makeDb();
    const { code } = await send(sb);
    for (let i = 0; i < 3; i++) expect((await findInvite(sb, code))?.used_at).toBeNull();
    expect(await playInvite(sb, code, NOW)).toMatchObject({ ok: true });
  });
  it("runs out after seven days", async () => {
    const { sb } = makeDb();
    const a = await send(sb, "Jake");
    const b = await send(sb, "Harry");
    expect(await playInvite(sb, a.code, later(7, -1000))).toMatchObject({ ok: true });
    expect(await playInvite(sb, b.code, later(7))).toMatchObject({ ok: false, status: 410 });
  });
  it("refuses someone who's been made an admin since", async () => {
    const users: Row[] = [{ user_id: "k", player_name: "Kai", is_admin: false, email: "kai@x.y" }];
    const { sb } = makeDb(users);
    const { code } = await send(sb, "Kai");
    users[0].is_admin = true;
    expect(await playInvite(sb, code, NOW)).toMatchObject({ ok: false, status: 403 });
  });
  it("gives the link back if signing in fails", async () => {
    const { sb, tables } = makeDb([], { signInFails: true });
    const { code } = await send(sb);
    await expect(playInvite(sb, code, NOW)).rejects.toThrow();
    expect(tables.player_invites[0].used_at).toBeNull();
  });
  it.each(["", "nope", "a".repeat(22), "../../etc/passwd", "a".repeat(5000)])("doesn't know %s", async (code) => {
    expect(await playInvite(makeDb().sb, code, NOW)).toMatchObject({ ok: false, status: 404 });
  });
});

it("says what's happened to a link", () => {
  const row = { used_at: null, cancelled_at: null, expires_at: later(7).toISOString() };
  expect(inviteState(row, NOW)).toBe("ready");
  expect(inviteState(row, later(7))).toBe("expired");
  expect(inviteState({ ...row, cancelled_at: "x" }, NOW)).toBe("cancelled");
  expect(inviteState({ ...row, used_at: "x", cancelled_at: "x" }, later(9))).toBe("used");
});

it("lists only the links that are still waiting", async () => {
  const { sb } = makeDb();
  await send(sb, "Jake");
  await send(sb, "Jake");
  const { code } = await send(sb, "Harry");
  await playInvite(sb, code, NOW);
  expect([...(await unusedInvites(sb)).keys()]).toEqual(["jake"]);
});

it("counts the days the way people do", () => {
  const note = (sent: string, now: string) => inviteNote(sent, new Date(Date.parse(sent) + 7 * 86_400_000).toISOString(), new Date(now));
  expect(note("2026-12-22T09:00:00Z", "2026-12-22T21:00:00Z")).toBe("Sent today · 7 days left");
  expect(note("2026-12-21T22:00:00Z", "2026-12-22T08:00:00Z")).toBe("Sent yesterday · 6 days left");
  expect(note("2026-12-22T09:00:00Z", "2026-12-28T09:00:00Z")).toBe("Sent 6 days ago · 1 day left");
  expect(note("2026-12-22T09:00:00Z", "2026-12-29T08:00:00Z")).toBe("Sent 7 days ago · runs out today");
  // 23:30 in London is still the same day there in summer, when UTC says otherwise.
  expect(note("2026-07-01T22:30:00Z", "2026-07-01T22:45:00Z")).toBe("Sent today · 7 days left");
});

it("writes the message to suit the player", () => {
  expect(inviteMessage("Jake", 4, false, "L")).toBe("Jake, this is your way into Poker Tracker. Your 4 nights are already on it. It's just for you, so don't pass it on.\n\nL");
  expect(inviteMessage("Sam", 1, false, "L")).toContain("Your first night's already on it.");
  expect(inviteMessage("Sam", 0, false, "L")).not.toContain("already");
  expect(inviteMessage("Kai", 7, true, "L")).toContain("Kai, here's a new way into Poker Tracker. It's just for you");
});
