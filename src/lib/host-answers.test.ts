import { describe, expect, it } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import { readChanges, saveAnswers, type AnswerChange } from "./host-answers";
import { hasNoRealEmail } from "./no-email";

type Row = Record<string, unknown>;
const uid = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const [HOST, BEN, FRI, SAT, SUN, GONE] = [1, 2, 11, 12, 13, 14].map(uid);
const TODAY = "2026-12-22";
const told = { response: "yes", addedBy: HOST } as const;
const own = { response: "yes", addedBy: null } as const;

/** Just enough of Supabase for host-answers.ts and the logins it makes. */
function makeDb(votes: Row[] = []) {
  const tables: Record<string, Row[]> = {
    users: [{ user_id: HOST, player_name: "Toby", is_admin: true }, { user_id: BEN, player_name: "Ben", is_admin: false }],
    poll_options: [
      { id: FRI, poll_id: "p", game_date: "2026-12-25" }, { id: SAT, poll_id: "p", game_date: "2026-12-26" },
      { id: SUN, poll_id: "p", game_date: TODAY }, { id: GONE, poll_id: "p", game_date: "2026-12-21" },
    ],
    rsvps: votes.map((v) => ({ poll_id: "p", added_by: null, ...v })),
  };
  const from = (table: string) => {
    const tests: ((r: Row) => boolean)[] = [];
    let act = () => tables[table].filter((r) => tests.every((t) => t(r)));
    const q = {
      select: () => q,
      eq: (k: string, v: unknown) => (tests.push((r) => r[k] === v), q),
      in: (k: string, v: unknown[]) => (tests.push((r) => v.includes(r[k])), q),
      ilike: (k: string, v: string) => (tests.push((r) => String(r[k]).toLowerCase() === v.toLowerCase()), q),
      upsert: (rows: Row[]) => {
        act = () => rows.map((row) => {
          const there = tables[table].find((r) => r.poll_option_id === row.poll_option_id && r.user_id === row.user_id);
          if (there) return Object.assign(there, row);
          tables[table].push(row);
          return row;
        });
        return q;
      },
      delete: () => {
        act = () => {
          tables[table] = tables[table].filter((r) => !tests.every((t) => t(r)));
          return [];
        };
        return q;
      },
      maybeSingle: async () => ({ data: act()[0] ?? null, error: null }),
      then: (ok: (v: unknown) => unknown) => Promise.resolve({ data: act().map((r) => ({ ...r })), error: null }).then(ok),
    };
    return q;
  };
  const admin = {
    createUser: async (u: { email: string; user_metadata: { player_name: string } }) => {
      const id = uid(100 + tables.users.length);
      tables.users.push({ user_id: id, email: u.email, player_name: u.user_metadata.player_name, is_admin: false });
      return { data: { user: { id } }, error: null };
    },
  };
  const noted: unknown[] = [];
  const rpc = async (_: string, args: unknown) => (noted.push(args), { error: null });
  const sb = { from, rpc, auth: { admin } } as unknown as SupabaseClient;
  const says = () => tables.rsvps.map((r) => [r.poll_option_id, r.user_id, r.response, r.added_by]);
  const save = (playerName: string, changes: AnswerChange[]) => saveAnswers(sb, { playerName, hostId: HOST, changes, today: TODAY });
  return { tables, says, save, noted };
}
const benSaid = (night: string, response: string, added_by: string | null = null) => ({ poll_option_id: night, user_id: BEN, response, added_by });

describe("what a host's screen can send", () => {
  const good = { optionId: FRI, seen: null, response: "yes" };
  it("takes answers for up to a week of nights", () => {
    expect(readChanges([good, { optionId: SAT, seen: told, response: null }])).toEqual([good, { optionId: SAT, seen: told, response: null }]);
    expect(readChanges([{ ...good, addedBy: null, extra: 1 }])).toEqual([{ ...good, addedBy: null }]);
  });
  it.each([
    [[]], [null], ["yes"], [[null]], [[{ ...good, optionId: "nope" }]], [[{ ...good, response: "perhaps" }]], [[{ optionId: FRI, seen: null }]],
    [[{ optionId: FRI, response: "yes" }]], [[{ ...good, seen: { response: "yes" } }]], [[{ ...good, addedBy: "toby" }]], [[good, good]],
    [Array.from({ length: 8 }, (_, i) => ({ ...good, optionId: uid(20 + i) }))],
  ])("refuses %j", (raw) => {
    expect(readChanges(raw)).toBeNull();
  });
});

describe("answering for someone", () => {
  it("saves it as added by the host", async () => {
    const { save, says } = makeDb();
    expect(await save("ben", [{ optionId: FRI, seen: null, response: "yes" }])).toMatchObject({ ok: true, userId: BEN, playerName: "Ben", rsvps: [{ user_id: BEN, added_by: HOST }], dates: { [FRI]: "2026-12-25" } });
    expect(says()).toEqual([[FRI, BEN, "yes", HOST]]);
  });
  it("makes someone a login the first time, and only then", async () => {
    const { save, tables, says } = makeDb();
    const first = await save("Harry", [{ optionId: FRI, seen: null, response: "yes" }]);
    const second = await save("Harry", [{ optionId: SAT, seen: null, response: "no" }]);
    expect(tables.users).toHaveLength(3);
    expect(tables.users[2]).toMatchObject({ player_name: "Harry", is_admin: false });
    expect(hasNoRealEmail(String(tables.users[2].email))).toBe(true);
    expect(first).toMatchObject({ ok: true, userId: tables.users[2].user_id });
    expect(second).toMatchObject({ ok: true, userId: tables.users[2].user_id });
    expect(says()).toHaveLength(2);
  });
  it("sets some nights and takes away others in one go", async () => {
    const { save, says } = makeDb([benSaid(FRI, "yes", HOST)]);
    await save("Ben", [{ optionId: FRI, seen: told, response: null }, { optionId: SAT, seen: null, response: "maybe" }]);
    expect(says()).toEqual([[SAT, BEN, "maybe", HOST]]);
  });
  it("takes tonight, but not a night that's been or isn't there, and makes no login for those", async () => {
    const { save, tables } = makeDb();
    expect(await save("Ben", [{ optionId: SUN, seen: null, response: "yes" }])).toMatchObject({ ok: true });
    expect(await save("Harry", [{ optionId: FRI, seen: null, response: "yes" }, { optionId: GONE, seen: null, response: "yes" }])).toMatchObject({ ok: false, status: 410 });
    expect(await save("Harry", [{ optionId: uid(99), seen: null, response: "yes" }])).toMatchObject({ ok: false, status: 404 });
    expect(tables.users).toHaveLength(2);
    expect(tables.rsvps).toHaveLength(1);
  });
});

describe("answers people gave themselves", () => {
  it("can be changed by a host who's seen them, but not taken away", async () => {
    const { save, says } = makeDb([benSaid(FRI, "yes")]);
    expect(await save("Ben", [{ optionId: FRI, seen: own, response: null }])).toMatchObject({ ok: false, status: 400 });
    expect(says()).toEqual([[FRI, BEN, "yes", null]]);
    expect(await save("Ben", [{ optionId: FRI, seen: own, response: "no" }])).toMatchObject({ ok: true });
    expect(says()).toEqual([[FRI, BEN, "no", HOST]]);
  });
  it.each([
    ["they'd just voted", benSaid(FRI, "yes"), null],
    ["they'd just agreed with the host", benSaid(FRI, "yes"), told],
    ["they'd just taken it away", null, told],
  ])("are left alone if %s", async (_, vote, seen) => {
    const { save, says } = makeDb(vote ? [vote] : []);
    const before = says();
    const both: AnswerChange[] = [{ optionId: FRI, seen, response: "no" }, { optionId: SAT, seen: null, response: "no" }];
    expect(await save("Ben", both)).toMatchObject({ ok: false, status: 409 });
    expect(says()).toEqual(before);
  });
  it("go back to being theirs with Undo", async () => {
    const { save, says } = makeDb([benSaid(FRI, "yes")]);
    await save("Ben", [{ optionId: FRI, seen: own, response: "no" }]);
    await save("Ben", [{ optionId: FRI, seen: { response: "no", addedBy: HOST }, response: "yes", addedBy: null }]);
    expect(says()).toEqual([[FRI, BEN, "yes", null]]);
  });
});

it("treats the host's own answers as their own vote", async () => {
  const { save, says } = makeDb();
  await save("Toby", [{ optionId: FRI, seen: null, response: "yes" }]);
  expect(says()).toEqual([[FRI, HOST, "yes", null]]);
  expect(await save("Toby", [{ optionId: FRI, seen: own, response: null }])).toMatchObject({ ok: true });
  expect(says()).toEqual([]);
});

it("notes the host pulling out themselves, so other hosts are told, but never someone they answer for", async () => {
  const { save, noted } = makeDb([{ poll_option_id: FRI, user_id: HOST, response: "yes" }, benSaid(FRI, "yes"), benSaid(SAT, "yes", HOST)]);
  await save("Ben", [{ optionId: FRI, seen: own, response: "no" }, { optionId: SAT, seen: told, response: null }]);
  expect(noted).toEqual([]);
  await save("Toby", [{ optionId: FRI, seen: own, response: "maybe" }, { optionId: SAT, seen: null, response: "no" }]);
  expect(noted).toEqual([{ p_user_id: HOST, p_option_id: FRI, p_came_in: false }]);
});
