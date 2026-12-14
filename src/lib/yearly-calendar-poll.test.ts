import { describe, expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import { insertYearlyCalendarPoll, UNIQUE_VIOLATION } from "./yearly-calendar-poll";

// Minimal fake Supabase builder, same idea as rsvp-reminders.test.ts: every
// `.from("polls")` chain resolves to the next queued response, and each
// chain call is recorded so we can check what was queried.
type Res = { data: unknown; error: { message: string; code?: string } | null };

function makeSb(responses: Res[]) {
  const calls: { method: string; args: unknown[] }[] = [];
  let i = 0;
  const from = vi.fn((table: string) => {
    calls.push({ method: "from", args: [table] });
    const builder: Record<string, unknown> = {};
    for (const method of ["insert", "select", "eq", "limit", "single"]) {
      builder[method] = vi.fn((...args: unknown[]) => {
        calls.push({ method, args });
        return builder;
      });
    }
    builder.then = (resolve: (v: Res) => unknown, reject?: (e: unknown) => unknown) =>
      Promise.resolve(responses[Math.min(i++, responses.length - 1)]).then(resolve, reject);
    return builder;
  });
  return { sb: { from } as unknown as SupabaseClient, calls };
}

const row = {
  weekend_start_date: "2028-01-01",
  status: "open" as const,
  created_by: "user-1",
  notes: "Yearly Calendar 2028",
  min_players: 4,
};

describe("insertYearlyCalendarPoll", () => {
  it("returns created with the new id when the insert succeeds", async () => {
    const { sb, calls } = makeSb([{ data: { id: "new-poll" }, error: null }]);
    await expect(insertYearlyCalendarPoll(sb, row)).resolves.toEqual({
      kind: "created",
      pollId: "new-poll",
    });
    expect(calls.find((c) => c.method === "insert")?.args[0]).toEqual(row);
    // No re-read on the happy path.
    expect(calls.filter((c) => c.method === "from")).toHaveLength(1);
  });

  it("on a 23505 unique violation, re-reads the winning row by date", async () => {
    const { sb, calls } = makeSb([
      { data: null, error: { message: "duplicate key value", code: UNIQUE_VIOLATION } },
      { data: [{ id: "winner-poll" }], error: null },
    ]);
    await expect(insertYearlyCalendarPoll(sb, row)).resolves.toEqual({
      kind: "exists",
      pollId: "winner-poll",
    });
    expect(calls).toContainEqual({ method: "eq", args: ["weekend_start_date", "2028-01-01"] });
  });

  it("reports an error if the re-read after 23505 finds nothing", async () => {
    const { sb } = makeSb([
      { data: null, error: { message: "duplicate key value", code: UNIQUE_VIOLATION } },
      { data: [], error: null },
    ]);
    await expect(insertYearlyCalendarPoll(sb, row)).resolves.toEqual({
      kind: "error",
      message: "duplicate key value",
    });
  });

  it("passes other insert errors through without re-reading", async () => {
    const { sb, calls } = makeSb([
      { data: null, error: { message: "permission denied", code: "42501" } },
    ]);
    await expect(insertYearlyCalendarPoll(sb, row)).resolves.toEqual({
      kind: "error",
      message: "permission denied",
    });
    expect(calls.filter((c) => c.method === "from")).toHaveLength(1);
  });
});
