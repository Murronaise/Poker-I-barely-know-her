import { describe, expect, it, vi, beforeEach } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { PushResult } from "@/lib/push";

vi.mock("@/lib/push", () => ({ sendPushToUsers: vi.fn() }));

import { sendPushToUsers } from "@/lib/push";
import { namesPreview, confirmDate, cancelDate } from "./game-confirm";

const mockedSend = vi.mocked(sendPushToUsers);

// ---------------------------------------------------------------------------
// A minimal fake Supabase query builder. Each `.from(table)` call pulls the
// next queued response for that table (so a function that queries the same
// table twice for different things, e.g. confirmDate's two poll_options
// reads, gets the right answer each time, in call order). Every chain method
// (select/insert/update/delete/eq/in/order) just records the call and
// returns the same thenable builder, matching how the real supabase-js
// query builder can be awaited directly or via .maybeSingle()/.single().
// ---------------------------------------------------------------------------
type Row = { data: unknown; error: { message: string; code?: string } | null };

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
    const chain = (method: string) =>
      vi.fn((...args: unknown[]) => {
        calls.push({ table, method, args });
        return builder;
      });
    for (const method of ["select", "insert", "update", "delete", "eq", "in", "order"]) {
      builder[method] = chain(method);
    }
    builder.maybeSingle = vi.fn(async () => terminalFor(table));
    builder.single = vi.fn(async () => terminalFor(table));
    builder.then = (resolve: (v: Row) => unknown, reject?: (e: unknown) => unknown) =>
      Promise.resolve(terminalFor(table)).then(resolve, reject);
    return builder;
  });
  return { from: from as unknown as SupabaseClient["from"], calls };
}

function sb(responses: Record<string, Row | Row[]>): SupabaseClient {
  return { from: makeSb(responses).from } as unknown as SupabaseClient;
}

const ok = (data: unknown): Row => ({ data, error: null });
const noRows = ok([]);
const pushResult = (sent: number): PushResult => ({ sent, errors: [] });

beforeEach(() => {
  mockedSend.mockReset();
  mockedSend.mockResolvedValue(pushResult(0));
});

describe("namesPreview", () => {
  it("formats 0, 1, 2 and 3 names", () => {
    expect(namesPreview([])).toBe("");
    expect(namesPreview(["Ann"])).toBe("Ann");
    expect(namesPreview(["Ann", "Bob"])).toBe("Ann and Bob");
    expect(namesPreview(["Ann", "Bob", "Cat"])).toBe("Ann, Bob and Cat");
  });

  it("past the max, shows a singular/plural '+N others'", () => {
    expect(namesPreview(["Ann", "Bob", "Cat", "Dan"])).toBe("Ann, Bob, Cat and 1 other");
    expect(namesPreview(["Ann", "Bob", "Cat", "Dan", "Eve", "Fay"])).toBe(
      "Ann, Bob, Cat and 3 others",
    );
  });

  it("honours a custom max", () => {
    expect(namesPreview(["A", "B", "C", "D"], 2)).toBe("A, B and 2 others");
  });
});

describe("confirmDate", () => {
  const FUTURE_DATE = "2099-12-31"; // always after "today" however this is run

  it("404s when the calendar option doesn't exist", async () => {
    const client = sb({ poll_options: ok(null) });
    const result = await confirmDate(client, "missing-option");
    expect(result).toEqual({ ok: false, status: 404, error: "calendar date not found" });
  });

  it("500s when the stored game_date isn't a clean ISO date", async () => {
    const client = sb({
      poll_options: ok({ id: "o1", game_date: "31/12/2099", start_time: null }),
    });
    const result = await confirmDate(client, "o1");
    expect(result).toEqual({ ok: false, status: 500, error: "calendar date is malformed" });
  });

  it("refuses to confirm a date that has already passed", async () => {
    const client = sb({
      poll_options: ok({ id: "o1", game_date: "2020-01-01", start_time: null }),
    });
    const result = await confirmDate(client, "o1");
    expect(result).toEqual({ ok: false, status: 400, error: "that date has already passed" });
  });

  it("is idempotent: confirming an already-confirmed date does nothing and sends nothing", async () => {
    // The push_sends insert reports a unique-violation (23505): this date
    // was already claimed by an earlier confirm.
    const client = sb({
      poll_options: [
        ok({ id: "o1", game_date: FUTURE_DATE, start_time: null }), // option fetch
        ok([{ id: "o1" }]), // same-day options
      ],
      rsvps: noRows,
      push_sends: { data: null, error: { message: "duplicate key", code: "23505" } },
    });
    const result = await confirmDate(client, "o1");
    expect(result).toEqual({ ok: true, date: FUTURE_DATE, alreadyConfirmed: true });
    expect(mockedSend).not.toHaveBeenCalled();
  });

  it("dry run reads everything but writes and sends nothing", async () => {
    const client = sb({
      poll_options: [
        ok({ id: "o1", game_date: FUTURE_DATE, start_time: "19:30:00" }),
        ok([{ id: "o1" }]),
      ],
      rsvps: ok([
        { user_id: "u-yes-1", response: "yes" },
        { user_id: "u-no-1", response: "no" },
      ]),
      push_sends: ok([]), // fetchPushSendRefs: date not already confirmed
      user_directory: ok([{ user_id: "u-yes-1", player_name: "Ann" }]),
      push_tokens: ok([{ user_id: "u-yes-1" }, { user_id: "u-other-1" }]),
      web_push_subscriptions: ok([]),
    });
    const result = await confirmDate(client, "o1", { dryRun: true });
    expect(result).toMatchObject({
      ok: true,
      dryRun: true,
      date: FUTURE_DATE,
      inCount: 1,
      yes: { recipients: 1 },
      others: { recipients: 1 }, // u-other-1: reachable, not yes, not no
    });
    expect(mockedSend).not.toHaveBeenCalled();
  });

  it("confirms a date: notifies yes-voters and everyone else reachable (except no-voters and the actor)", async () => {
    const client = sb({
      poll_options: [
        ok({ id: "o1", game_date: FUTURE_DATE, start_time: "19:30:00" }),
        ok([{ id: "o1" }]),
      ],
      rsvps: ok([
        { user_id: "u-yes-1", response: "yes" },
        { user_id: "u-yes-2", response: "yes" },
        { user_id: "u-no-1", response: "no" },
      ]),
      push_sends: ok(null), // claimPushSend: insert succeeds, no error
      user_directory: ok([
        { user_id: "u-yes-1", player_name: "Bob" },
        { user_id: "u-yes-2", player_name: "Ann" },
      ]),
      // u-actor is reachable too (e.g. the admin's own phone), but confirming
      // must never notify the actor themselves.
      push_tokens: ok([{ user_id: "u-other-1" }, { user_id: "u-no-1" }, { user_id: "u-actor" }]),
      web_push_subscriptions: ok([]),
    });
    mockedSend.mockResolvedValueOnce(pushResult(2)).mockResolvedValueOnce(pushResult(1));

    const result = await confirmDate(client, "o1", { actorUserId: "u-actor" });
    expect(result).toMatchObject({ ok: true, confirmed: true, date: FUTURE_DATE });
    if (!result.ok || !("confirmed" in result)) throw new Error("expected confirmed result");
    expect(result.yes).toEqual({ recipients: 2, sent: 2 });
    expect(result.others).toEqual({ recipients: 1, sent: 1 }); // u-other-1 only: u-no-1 excluded, u-actor excluded

    // First call: the yes-voters, names sorted alphabetically, actor excluded.
    expect(mockedSend).toHaveBeenNthCalledWith(
      1,
      ["u-yes-1", "u-yes-2"],
      expect.objectContaining({
        title: expect.stringContaining("Game on"),
        body: expect.stringContaining("Ann and Bob"),
        type: "game-confirmed",
      }),
    );
    // Second call: everyone else reachable, with the rsvp quick-action buttons.
    expect(mockedSend).toHaveBeenNthCalledWith(
      2,
      ["u-other-1"],
      expect.objectContaining({
        title: "Game on, are you in?",
        rsvp: { optionIds: ["o1"], lastDate: FUTURE_DATE },
      }),
    );
  });
});

describe("cancelDate", () => {
  const DATE = "2099-06-15";

  it("fails when the date isn't confirmed anywhere", async () => {
    const client = sb({
      poll_options: [ok({ id: "o1", game_date: DATE, start_time: null }), ok([{ id: "o1" }])],
      push_sends: ok([]), // no confirmed ref
      polls: ok([]), // no poll confirmed on this option either
    });
    const result = await cancelDate(client, "o1");
    expect(result).toEqual({ ok: false, status: 400, error: "that date isn't confirmed" });
  });

  it("undoes both places a date can be confirmed: the push_sends row and a directly-confirmed poll", async () => {
    const client = sb({
      poll_options: [ok({ id: "o1", game_date: DATE, start_time: null }), ok([{ id: "o1" }])],
      push_sends: ok([{ ref: DATE }]), // confirmed via push_sends
      polls: [ok([{ id: "poll-1" }]), ok(null)], // select -> poll-1; update -> ok
    });
    const result = await cancelDate(client, "o1");
    expect(result).toMatchObject({ ok: true, cancelled: true, pollsCancelled: ["poll-1"] });
  });

  it("notify=true alerts the same audience confirmDate would have, minus the actor", async () => {
    const client = sb({
      poll_options: [ok({ id: "o1", game_date: DATE, start_time: null }), ok([{ id: "o1" }])],
      push_sends: ok([{ ref: DATE }]),
      polls: ok([]),
      rsvps: ok([
        { user_id: "u-yes-1", response: "yes" },
        { user_id: "u-no-1", response: "no" },
      ]),
      push_tokens: ok([{ user_id: "u-yes-1" }, { user_id: "u-other-1" }, { user_id: "u-no-1" }]),
      web_push_subscriptions: ok([]),
    });
    mockedSend.mockResolvedValueOnce(pushResult(2));

    const result = await cancelDate(client, "o1", { notify: true, actorUserId: "u-actor" });
    expect(result).toMatchObject({ ok: true, cancelled: true });
    expect(mockedSend).toHaveBeenCalledTimes(1);
    const [recipients, message] = mockedSend.mock.calls[0];
    expect(new Set(recipients)).toEqual(new Set(["u-yes-1", "u-other-1"])); // no-voter excluded
    expect(message).toMatchObject({ title: expect.stringContaining("Game's off") });
  });
});

describe("cancellation marker", () => {
  const DATE = "2099-06-15";
  const option = () => [ok({ id: "o1", game_date: DATE, start_time: null }), ok([{ id: "o1" }])];
  const methods = (calls: { table: string; method: string; args: unknown[] }[]) =>
    calls.filter((c) => c.table === "push_sends" && ["insert", "delete"].includes(c.method));

  it("cancel records it before releasing the confirmation, tolerating a duplicate", async () => {
    const fake = makeSb({
      poll_options: option(),
      push_sends: [ok([{ ref: DATE }]), { data: null, error: { message: "dup", code: "23505" } }, ok(null)],
      polls: ok([]),
    });
    const result = await cancelDate(fake as unknown as SupabaseClient, "o1");
    expect(result).toMatchObject({ ok: true, cancelled: true });
    expect(methods(fake.calls).map((c) => c.method)).toEqual(["insert", "delete"]);
    expect(methods(fake.calls)[0].args[0]).toEqual({ kind: "game-cancelled", ref: DATE });
  });

  it("cancel fails and changes nothing when the marker can't be written", async () => {
    const fake = makeSb({
      poll_options: option(),
      push_sends: [ok([{ ref: DATE }]), { data: null, error: { message: "boom" } }],
      polls: ok([]),
    });
    const result = await cancelDate(fake as unknown as SupabaseClient, "o1");
    expect(result).toMatchObject({ ok: false, status: 503 });
    expect(methods(fake.calls).map((c) => c.method)).toEqual(["insert"]);
  });

  it("an admin confirming clears it; the cron doesn't", async () => {
    for (const [actorUserId, expected] of [["u-admin", ["insert", "delete"]], [null, ["insert"]]] as const) {
      const fake = makeSb({ poll_options: option(), rsvps: noRows, push_sends: ok(null) });
      await confirmDate(fake as unknown as SupabaseClient, "o1", { actorUserId });
      expect(methods(fake.calls).map((c) => c.method)).toEqual(expected);
    }
  });
});
