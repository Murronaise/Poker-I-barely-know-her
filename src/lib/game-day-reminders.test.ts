import { describe, expect, it, vi, beforeEach } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";

// `todayIsoLondon` and `formatStartTime` are left real (pure date/text
// helpers) so the year-boundary assertions below exercise the actual
// "what day is it in London" logic, not a stand-in. Only the I/O functions
// are replaced.
vi.mock("@/lib/supabase/service", () => ({ createSupabaseServiceClient: vi.fn() }));
vi.mock("@/lib/push", () => ({ sendPushToUsers: vi.fn() }));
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
import { claimPushSend, fetchPushSendRefs, reachablePushUserIds, releasePushSend } from "@/lib/push-sends";
import { sendGameDayReminders } from "./game-day-reminders";

const mockedCreateClient = vi.mocked(createSupabaseServiceClient);
const mockedSend = vi.mocked(sendPushToUsers);
const mockedClaim = vi.mocked(claimPushSend);
const mockedFetchRefs = vi.mocked(fetchPushSendRefs);
const mockedReachable = vi.mocked(reachablePushUserIds);
const mockedRelease = vi.mocked(releasePushSend);

type Row = { data: unknown; error: { message: string } | null };
const ok = (data: unknown): Row => ({ data, error: null });

function makeSb(responses: Record<string, Row>) {
  const from = vi.fn((table: string) => {
    const builder: Record<string, unknown> = {};
    for (const method of ["select", "eq", "in"]) {
      builder[method] = vi.fn(() => builder);
    }
    builder.then = (resolve: (v: Row) => unknown, reject?: (e: unknown) => unknown) =>
      Promise.resolve(responses[table] ?? { data: [], error: null }).then(resolve, reject);
    return builder;
  });
  return { from } as unknown as SupabaseClient;
}

beforeEach(() => {
  vi.clearAllMocks();
  mockedCreateClient.mockReturnValue({} as SupabaseClient);
  mockedClaim.mockResolvedValue({ status: "claimed" });
  mockedReachable.mockResolvedValue([]);
  mockedSend.mockResolvedValue({ sent: 0, errors: [] });
});

describe("sendGameDayReminders: whether today is a confirmed game day", () => {
  it("skips when today has no confirmed game", async () => {
    mockedFetchRefs.mockResolvedValue({ refs: new Set(), error: null });
    const result = await sendGameDayReminders(new Date("2026-12-11T08:00:00Z"));
    expect(result).toEqual({ skipped: true, reason: "no confirmed game today", date: "2026-12-11" });
  });

  it("skips when there's no calendar option for today, even if confirmed", async () => {
    mockedFetchRefs.mockResolvedValue({ refs: new Set(["2026-12-11"]), error: null });
    mockedCreateClient.mockReturnValue(makeSb({ poll_options: ok([]) }));
    const result = await sendGameDayReminders(new Date("2026-12-11T08:00:00Z"));
    expect(result).toEqual({
      skipped: true,
      reason: "no calendar option for today",
      date: "2026-12-11",
    });
  });
});

describe("sendGameDayReminders: the daily dedup key across the year boundary", () => {
  // The claim key is the London calendar date. 31 Dec late at night and
  // 1 Jan just after midnight must claim DIFFERENT keys, with no
  // off-by-one -- London is GMT (UTC+0) in December/January, so this also
  // pins down the plain "today" computation, not just a DST edge.
  it("claims '2026-12-31', not '2027-01-01', late on New Year's Eve", async () => {
    mockedFetchRefs.mockResolvedValue({ refs: new Set(["2026-12-31"]), error: null });
    mockedCreateClient.mockReturnValue(
      makeSb({
        poll_options: ok([{ id: "opt-1", start_time: "19:00:00" }]),
        rsvps: ok([]),
      }),
    );
    mockedReachable.mockResolvedValue(["u1"]);
    mockedSend.mockResolvedValue({ sent: 1, errors: [] });

    const result = await sendGameDayReminders(new Date("2026-12-31T23:50:00Z"));
    expect(result).toMatchObject({ skipped: false, date: "2026-12-31" });
    expect(mockedClaim).toHaveBeenCalledWith(expect.anything(), "game-day", "2026-12-31");
  });

  it("claims '2027-01-01', not '2026-12-31', just after midnight on New Year's Day", async () => {
    mockedFetchRefs.mockResolvedValue({ refs: new Set(["2027-01-01"]), error: null });
    mockedCreateClient.mockReturnValue(
      makeSb({
        poll_options: ok([{ id: "opt-1", start_time: "19:00:00" }]),
        rsvps: ok([]),
      }),
    );
    mockedReachable.mockResolvedValue(["u1"]);
    mockedSend.mockResolvedValue({ sent: 1, errors: [] });

    const result = await sendGameDayReminders(new Date("2027-01-01T00:05:00Z"));
    expect(result).toMatchObject({ skipped: false, date: "2027-01-01" });
    expect(mockedClaim).toHaveBeenCalledWith(expect.anything(), "game-day", "2027-01-01");
  });
});

describe("sendGameDayReminders: who gets what", () => {
  const now = new Date("2026-12-11T08:00:00Z");
  const date = "2026-12-11";

  beforeEach(() => {
    mockedFetchRefs.mockResolvedValue({ refs: new Set([date]), error: null });
  });

  it("sends 'See you there' (no buttons) to yes, a maybe nudge and an unanswered nudge (both with buttons) when there's one option", async () => {
    mockedCreateClient.mockReturnValue(
      makeSb({
        poll_options: ok([{ id: "opt-1", start_time: "19:00:00" }]),
        rsvps: ok([
          { user_id: "u-yes", response: "yes" },
          { user_id: "u-maybe", response: "maybe" },
        ]),
      }),
    );
    mockedReachable.mockResolvedValue(["u-yes", "u-maybe", "u-unanswered"]);
    mockedSend.mockResolvedValue({ sent: 1, errors: [] });

    const result = await sendGameDayReminders(now);
    expect(result).toMatchObject({ skipped: false, inCount: 1 });

    expect(mockedSend).toHaveBeenCalledTimes(3);
    const [inCall, maybeCall, unansweredCall] = mockedSend.mock.calls;
    expect(inCall[0]).toEqual(["u-yes"]);
    expect(inCall[1]).not.toHaveProperty("rsvp");
    expect(inCall[1].body).toContain("See you there!");

    expect(maybeCall[0]).toEqual(["u-maybe"]);
    expect(maybeCall[1].body).toContain("You said maybe");
    expect(maybeCall[1]).toMatchObject({ rsvp: { optionIds: ["opt-1"], lastDate: date } });

    expect(unansweredCall[0]).toEqual(["u-unanswered"]);
    expect(unansweredCall[1].body).toContain("Are you in?");
    expect(unansweredCall[1]).toMatchObject({ rsvp: { optionIds: ["opt-1"], lastDate: date } });
  });

  it("omits the quick-RSVP buttons when the date maps to more than one calendar option", async () => {
    mockedCreateClient.mockReturnValue(
      makeSb({
        poll_options: ok([
          { id: "opt-1", start_time: "19:00:00" },
          { id: "opt-2", start_time: "19:00:00" },
        ]),
        rsvps: ok([]),
      }),
    );
    mockedReachable.mockResolvedValue(["u-unanswered"]);
    mockedSend.mockResolvedValue({ sent: 1, errors: [] });

    await sendGameDayReminders(now);
    const unansweredCall = mockedSend.mock.calls.find((c) => c[0].includes("u-unanswered"))!;
    expect(unansweredCall[1]).not.toHaveProperty("rsvp");
  });
});

describe("sendGameDayReminders: idempotency and failure handling", () => {
  const now = new Date("2026-12-11T08:00:00Z");
  const date = "2026-12-11";

  beforeEach(() => {
    mockedFetchRefs.mockResolvedValue({ refs: new Set([date]), error: null });
    mockedCreateClient.mockReturnValue(
      makeSb({
        poll_options: ok([{ id: "opt-1", start_time: "19:00:00" }]),
        rsvps: ok([]),
      }),
    );
    mockedReachable.mockResolvedValue(["u1"]);
  });

  it("does not send twice: a duplicate claim is skipped", async () => {
    mockedClaim.mockResolvedValue({ status: "duplicate" });
    const result = await sendGameDayReminders(now);
    expect(result).toEqual({ skipped: true, reason: "already sent today", date });
    expect(mockedSend).not.toHaveBeenCalled();
  });

  it("releases the claim when nothing at all could be delivered, so a re-run can retry", async () => {
    mockedSend.mockResolvedValue({ sent: 0, errors: ["push failed"] });
    mockedRelease.mockResolvedValue(null);
    const result = await sendGameDayReminders(now);
    expect(result).toMatchObject({ skipped: false, sent: 0 });
    expect(mockedRelease).toHaveBeenCalledWith(expect.anything(), "game-day", date);
  });
});
