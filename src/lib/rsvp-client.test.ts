import { describe, expect, it } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import { saveRsvp, whoWillBeTold } from "./rsvp-client";

type Row = Record<string, unknown>;

/** A pretend database that can only be read. A table that isn't there gives an error, as a lost signal does. */
function makeSb(tables: Record<string, Row[]>) {
  const from = (table: string) => {
    let rows: Row[] | undefined = tables[table];
    const keep = (test: (r: Row) => boolean) => ((rows = rows?.filter(test)), q);
    const q = {
      select: () => q,
      eq: (k: string, v: unknown) => keep((r) => r[k] === v),
      neq: (k: string, v: unknown) => keep((r) => r[k] !== v),
      in: (k: string, v: unknown[]) => keep((r) => v.includes(r[k])),
      then: (ok: (v: unknown) => unknown) => Promise.resolve({ data: rows ?? null, error: rows ? null : { message: "no signal" } }).then(ok),
    };
    return q;
  };
  return { from } as unknown as SupabaseClient;
}

describe("whoWillBeTold", () => {
  const FRIDAY = "2027-01-29";
  const [friday, saturday] = [FRIDAY, "2027-01-30"].map((game_date) => ({ game_date, start_time: "19:30:00" }));
  const monday = new Date("2027-01-25T18:42:00Z");
  const push_sends = [{ kind: "game-confirmed", ref: FRIDAY }, { kind: "game-day", ref: "2027-01-30" }];
  const user_directory = [
    { user_id: "toby", player_name: "Toby", is_admin: true },
    { user_id: "sam", player_name: "Sam", is_admin: true },
    { user_id: "ben", player_name: "Ben", is_admin: false },
  ];
  const sb = makeSb({ push_sends, user_directory });

  it("names every host but the person themselves", async () => {
    expect(await whoWillBeTold(sb, "ben", [friday], monday)).toBe("Toby and Sam will be told.");
    expect(await whoWillBeTold(sb, "sam", [saturday, friday], monday)).toBe("Toby will be told.");
  });
  it("says nothing for a night that isn't locked in, or to the only host", async () => {
    expect(await whoWillBeTold(sb, "ben", [saturday], monday)).toBeNull();
    expect(await whoWillBeTold(sb, "ben", [], monday)).toBeNull();
    expect(await whoWillBeTold(makeSb({ push_sends, user_directory: user_directory.slice(0, 1) }), "toby", [friday], monday)).toBeNull();
  });
  it("says nothing once the night's started, as nobody's told by then", async () => {
    expect(await whoWillBeTold(sb, "ben", [friday], new Date("2027-01-29T19:29:00Z"))).toBe("Toby and Sam will be told.");
    expect(await whoWillBeTold(sb, "ben", [friday], new Date("2027-01-29T19:30:00Z"))).toBeNull();
  });
  it("says nothing if it can't find out", async () => {
    expect(await whoWillBeTold(makeSb({ user_directory }), "ben", [friday], monday)).toBeNull();
    expect(await whoWillBeTold(makeSb({ push_sends }), "ben", [friday], monday)).toBeNull();
  });
});

describe("saving an answer", () => {
  const fake = (error: { message: string } | null = null, stillThere = false) => {
    const calls: unknown[] = [];
    let looks = 0;
    const q = {
      upsert: (row: unknown, how: unknown) => (calls.push(["upsert", row, how]), q),
      delete: () => (calls.push(["delete"]), q),
      eq: (col: string, v: string) => (calls.push([col, v]), q),
      select: () => q,
      single: async () => ({ data: error ? null : { id: "r1" }, error }),
      then: (done: (v: unknown) => unknown) => done({ data: stillThere && looks++ > 0 ? [{ id: "r1" }] : [], error }),
    };
    return { calls, sb: { from: () => q } as unknown as SupabaseClient };
  };
  const vote = { pollId: "p", optionId: "o", userId: "u" };
  it("goes by night and player, so an answer from another phone can't get in the way", async () => {
    const yes = fake();
    expect(await saveRsvp(yes.sb, { ...vote, response: "yes" })).toBe("r1");
    expect(yes.calls).toEqual([["upsert", { poll_id: "p", poll_option_id: "o", user_id: "u", response: "yes" }, { onConflict: "poll_option_id,user_id" }]]);
    const none = fake();
    expect(await saveRsvp(none.sb, { ...vote, response: null })).toBeNull();
    expect(none.calls.slice(0, 3)).toEqual([["delete"], ["poll_option_id", "o"], ["user_id", "u"]]);
  });
  it("says so when it didn't save", async () => {
    for (const response of ["no", null] as const) await expect(saveRsvp(fake({ message: "down" }).sb, { ...vote, response })).rejects.toBeTruthy();
  });
  it("says so when the answer is still there after taking it away", async () => {
    await expect(saveRsvp(fake(null, true).sb, { ...vote, response: null })).rejects.toThrow("logged out");
  });
});
