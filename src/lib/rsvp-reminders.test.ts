import { describe, expect, it, vi, beforeEach } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";

// `upcomingFirstAndLastWeekends` (from "@/lib/polls") and
// `selectWeekendReminderRecipients` (from "@/lib/reminder-recipients") are
// left real: they're pure and already exercised by this file's own logic,
// so the New Year test below drives the *actual* weekend/year maths. Only
// the I/O boundary is mocked.
vi.mock("@/lib/supabase/service", () => ({ createSupabaseServiceClient: vi.fn() }));
vi.mock("@/lib/push", () => ({ sendPushToUsers: vi.fn() }));
vi.mock("@/lib/admin-alert", () => ({ alertAdmins: vi.fn() }));
vi.mock("@/lib/push-sends", async (importOriginal) => {
  const actual = await importOriginal<typeof import("./push-sends")>();
  return {
    ...actual,
    claimPushSend: vi.fn(),
    fetchPushSendRefs: vi.fn(),
    reachablePushUserIds: vi.fn(),
    releasePushSend: vi.fn(),
  };
});

import { createSupabaseServiceClient } from "@/lib/supabase/service";
import { sendPushToUsers } from "@/lib/push";
import { alertAdmins } from "@/lib/admin-alert";
import { claimPushSend, fetchPushSendRefs, reachablePushUserIds } from "@/lib/push-sends";
import { sendGameWeekendReminders } from "./rsvp-reminders";

const mockedCreateClient = vi.mocked(createSupabaseServiceClient);
const mockedSend = vi.mocked(sendPushToUsers);
const mockedAlert = vi.mocked(alertAdmins);
const mockedClaim = vi.mocked(claimPushSend);
const mockedFetchRefs = vi.mocked(fetchPushSendRefs);
const mockedReachable = vi.mocked(reachablePushUserIds);

// ---------------------------------------------------------------------------
// Minimal fake Supabase builder: each `.from(table)` call pulls the next
// queued response for that table, and records every chain call so the test
// can assert on exactly what was queried (the weekend/year filters, in
// particular).
// ---------------------------------------------------------------------------
type Row = { data: unknown; error: { message: string } | null };
const ok = (data: unknown): Row => ({ data, error: null });

function makeSb(responses: Record<string, Row | Row[]>) {
  const calls: { table: string; method: string; args: unknown[] }[] = [];
  const counters: Record<string, number> = {};
  const terminalFor = (table: string): Row => {
    const r = responses[table];
    if (!r) return { data: [], error: null };
    if (Array.isArray(r)) {
      const i = counters[table] ?? 0;
      counters[table] = i + 1;
      return r[Math.min(i, r.length - 1)];
    }
    return r;
  };
  const from = vi.fn((table: string) => {
    const builder: Record<string, unknown> = {};
    for (const method of ["select", "eq", "in", "order"]) {
      builder[method] = vi.fn((...args: unknown[]) => {
        calls.push({ table, method, args });
        return builder;
      });
    }
    builder.then = (resolve: (v: Row) => unknown, reject?: (e: unknown) => unknown) =>
      Promise.resolve(terminalFor(table)).then(resolve, reject);
    return builder;
  });
  return { from, calls };
}

function argsFor(calls: { table: string; method: string; args: unknown[] }[], table: string, method: string) {
  return calls.filter((c) => c.table === table && c.method === method).map((c) => c.args);
}

beforeEach(() => {
  vi.clearAllMocks();
  mockedFetchRefs.mockResolvedValue({ refs: new Set(), error: null });
  mockedReachable.mockResolvedValue([]);
  mockedClaim.mockResolvedValue({ status: "claimed" });
  mockedSend.mockResolvedValue({ sent: 0, errors: [] });
  mockedAlert.mockResolvedValue({ sent: 0, errors: [] });
});

describe("sendGameWeekendReminders: only runs on a Monday", () => {
  it("skips on a non-Monday without touching the database", async () => {
    const tuesday = new Date(Date.UTC(2026, 11, 15, 9, 0)); // Tue 15 Dec 2026
    const result = await sendGameWeekendReminders(tuesday);
    expect(result).toMatchObject({ skipped: true, reason: "today is not Monday" });
    expect(mockedCreateClient).not.toHaveBeenCalled();
  });
});

describe("sendGameWeekendReminders: already-confirmed weekend", () => {
  it("skips when any date in the weekend is already confirmed", async () => {
    mockedCreateClient.mockReturnValue({} as SupabaseClient);
    mockedFetchRefs.mockResolvedValue({ refs: new Set(["2026-12-18"]), error: null });
    const monday = new Date(Date.UTC(2026, 11, 14, 9, 0)); // Mon 14 Dec 2026
    const result = await sendGameWeekendReminders(monday);
    expect(result.skipped).toBe(true);
    if (result.skipped) expect(result.reason).toContain("2026-12-18");
  });
});

describe("sendGameWeekendReminders: New Year boundary", () => {
  // The group's last weekend of Dec 2027 is Fri 31 Dec – Mon 3 Jan 2028: a
  // real Fri-Mon game weekend that spans the turn of the year. This is
  // exactly the case src/lib/rsvp-reminders.ts's own comment calls out:
  // "A Fri-Mon span can cross New Year, so look up every year involved."
  const monday = new Date(Date.UTC(2027, 11, 27, 9, 0)); // Mon 27 Dec 2027

  it("looks up the yearly calendar poll for BOTH years, and merges their options", async () => {
    const { from, calls } = makeSb({
      polls: ok([
        { id: "poll-2027", notes: "Yearly Calendar 2027" },
        { id: "poll-2028", notes: "Yearly Calendar 2028" },
      ]),
      poll_options: ok([
        { id: "opt-dec31", game_date: "2027-12-31" },
        { id: "opt-jan1", game_date: "2028-01-01" },
      ]),
      rsvps: ok([]),
    });
    mockedCreateClient.mockReturnValue({ from } as unknown as SupabaseClient);
    mockedReachable.mockResolvedValue(["u1", "u2"]);
    mockedSend.mockResolvedValue({ sent: 2, errors: [] });

    const result = await sendGameWeekendReminders(monday);

    expect(result).toMatchObject({ skipped: false, weekend: "2027-12-31" });

    // The yearly-poll lookup queried BOTH 1 Jan 2027 and 1 Jan 2028 — not
    // just the Friday's own year (2027), which would have missed the poll
    // covering the 1/2/3 Jan options.
    const pollsIn = argsFor(calls, "polls", "in");
    expect(pollsIn).toHaveLength(1);
    expect(pollsIn[0][0]).toBe("weekend_start_date");
    expect(pollsIn[0][1]).toEqual(["2027-01-01", "2028-01-01"]);

    // Both yearly polls' ids were used to find this weekend's options, and
    // every day of the Thu-Mon span (crossing into 2028) was in scope.
    const optionsIn = argsFor(calls, "poll_options", "in");
    expect(optionsIn[0]).toEqual(["poll_id", ["poll-2027", "poll-2028"]]);
    expect(optionsIn[1]).toEqual([
      "game_date",
      ["2027-12-30", "2027-12-31", "2028-01-01", "2028-01-02", "2028-01-03"],
    ]);

    // The reminder went out, keyed on the whole merged option set.
    expect(mockedSend).toHaveBeenCalledWith(
      ["u1", "u2"],
      expect.objectContaining({
        rsvp: { optionIds: ["opt-dec31", "opt-jan1"], lastDate: "2028-01-01" },
      }),
      expect.anything(),
    );
  });

  it("counts New Year's Eve when it's the Thursday before a bank holiday", async () => {
    const { from } = makeSb({
      polls: ok([{ id: "p", notes: "Yearly Calendar 2026" }]),
      poll_options: ok([{ id: "sun", game_date: "2027-01-03" }, { id: "eve", game_date: "2026-12-31" }]),
      rsvps: ok([{ user_id: "u1", poll_option_id: "eve", response: "yes" }]),
    });
    mockedCreateClient.mockReturnValue({ from } as unknown as SupabaseClient);
    mockedReachable.mockResolvedValue(["u1", "u2"]);
    mockedSend.mockResolvedValue({ sent: 1, errors: [] });

    await sendGameWeekendReminders(new Date(Date.UTC(2026, 11, 28, 8, 0)));

    expect(mockedSend).toHaveBeenCalledWith(
      ["u2"],
      expect.objectContaining({
        body: "Thu 31 Dec – Sun 3 Jan. 1 in so far. Tap to pick your days.",
        rsvp: { optionIds: ["sun", "eve"], lastDate: "2027-01-03" },
      }),
      expect.anything(),
    );
  });

  it("does not send the reminder a second time the same Monday", async () => {
    const { from } = makeSb({
      polls: ok([{ id: "poll-2027", notes: "Yearly Calendar 2027" }]),
      poll_options: ok([{ id: "opt-dec31", game_date: "2027-12-31" }]),
      rsvps: ok([]),
    });
    mockedCreateClient.mockReturnValue({ from } as unknown as SupabaseClient);
    mockedReachable.mockResolvedValue(["u1"]);
    mockedClaim.mockResolvedValue({ status: "duplicate" });

    const result = await sendGameWeekendReminders(monday);
    expect(result).toMatchObject({ skipped: true, reason: expect.stringContaining("already sent") });
    expect(mockedSend).not.toHaveBeenCalled();
  });
});
