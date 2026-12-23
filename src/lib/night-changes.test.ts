import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import { noteAccountGoing, noteChanges } from "./night-changes";

type Reply = { data?: unknown; error?: { message: string } | null };

/** Each table gives one answer, and `rpc` keeps what it was asked to note. */
function makeSb(tables: Record<string, Reply> = {}, rpc: () => Promise<Reply> = async () => ({ error: null })) {
  const noted: unknown[] = [];
  const from = (table: string) => {
    const q: Record<string, unknown> = {};
    for (const step of ["select", "eq", "in", "gte"]) q[step] = () => q;
    q.then = (ok: (v: Reply) => unknown) => Promise.resolve({ data: [], error: null, ...tables[table] }).then(ok);
    return q;
  };
  const sb = { from, rpc: (_: string, args: unknown) => (noted.push(args), rpc()) } as unknown as SupabaseClient;
  return { sb, noted };
}
const note = (p_option_id: string, p_came_in: boolean) => ({ p_user_id: "ben", p_option_id, p_came_in });

beforeEach(() => void vi.spyOn(console, "error").mockImplementation(() => {}));
afterEach(() => vi.restoreAllMocks());

describe("noteChanges", () => {
  it("only notes going in or out", async () => {
    const { sb, noted } = makeSb();
    await noteChanges(sb, "ben", [
      { optionId: "out", before: "yes", after: "no" },
      { optionId: "cleared", before: "yes", after: null },
      { optionId: "in", before: undefined, after: "yes" },
      { optionId: "same", before: "yes", after: "yes" },
      { optionId: "never", before: "maybe", after: "no" },
    ]);
    expect(noted).toEqual([note("out", false), note("cleared", false), note("in", true)]);
  });

  it.each([
    ["the database says no", async () => ({ error: { message: "no such function" } })],
    ["there's no signal", async () => { throw new Error("fetch failed"); }],
  ])("never gets in the way of a vote if %s", async (_, rpc) => {
    const { sb } = makeSb({}, rpc);
    await expect(noteChanges(sb, "ben", [{ optionId: "out", before: "yes", after: "no" }])).resolves.toBeUndefined();
    expect(console.error).toHaveBeenCalledOnce();
  });
});

describe("noteAccountGoing", () => {
  it("notes them out of the nights they're in for", async () => {
    const { sb, noted } = makeSb({ rsvps: { data: [{ poll_option_id: "fri" }, { poll_option_id: "old" }] }, poll_options: { data: [{ id: "fri" }] } });
    await noteAccountGoing(sb, "ben", "2027-01-25");
    expect(noted).toEqual([note("fri", false)]);
  });

  it("lets the account go even if that can't be read", async () => {
    const { sb, noted } = makeSb({ rsvps: { data: null, error: { message: "no signal" } } });
    await expect(noteAccountGoing(sb, "ben", "2027-01-25")).resolves.toBeUndefined();
    expect(noted).toEqual([]);
  });
});
