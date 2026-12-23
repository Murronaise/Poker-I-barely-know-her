import { describe, expect, it } from "vitest";
import { housekeepingOutcome, settlementOutcome } from "./cron-outcome";

const quiet = {
  autoConfirm: { errors: [], results: [] },
  reminders: { skipped: true, reason: "today is not Monday" },
  gameDay: { skipped: false, sent: 0, errors: [] },
};

describe("housekeepingOutcome", () => {
  it("is ok when there was nothing to do or nobody to send to", () => {
    expect(housekeepingOutcome(quiet)).toEqual({ ok: true });
  });

  it("is ok when some sends failed but others were delivered", () => {
    expect(
      housekeepingOutcome({ ...quiet, gameDay: { sent: 3, errors: ["one dead phone"] } }),
    ).toEqual({ ok: true });
  });

  it("fails when the calendar couldn't be topped up", () => {
    expect(housekeepingOutcome({ ...quiet, calendar: {} })).toEqual({ ok: true });
    expect(housekeepingOutcome({ ...quiet, calendar: { error: "nights: db down" } })).toEqual({
      ok: false,
      error: "calendar: nights: db down",
    });
  });

  it("fails when the drop-out alert's own timer has stopped", () => {
    expect(housekeepingOutcome({ ...quiet, dropOuts: {} })).toEqual({ ok: true });
    expect(housekeepingOutcome({ ...quiet, dropOuts: { error: "the timer isn't getting through" } })).toEqual({
      ok: false,
      error: "drop-outs: the timer isn't getting through",
    });
  });

  it("fails on auto-confirm errors and a reminder step that threw", () => {
    expect(
      housekeepingOutcome({
        ...quiet,
        autoConfirm: { errors: ["rsvps fetch: boom"], results: [] },
        reminders: { skipped: true, reason: "error", error: "db down" },
      }),
    ).toEqual({
      ok: false,
      error: "auto-confirm: rsvps fetch: boom; weekend reminder: db down",
    });
  });

  it("fails when errors meant nothing was delivered", () => {
    const result = housekeepingOutcome({
      ...quiet,
      autoConfirm: {
        errors: [],
        results: [
          { ok: true, date: "2027-01-02", yes: { sent: 0 }, others: { sent: 0 }, errors: ["no key"] },
        ],
      },
      gameDay: { sent: 0, errors: ["no key"] },
    });
    expect(result).toEqual({ ok: false, error: "auto-confirm 2027-01-02: no key; game day: no key" });
  });
});

describe("settlementOutcome", () => {
  it("follows the summary and the webhook", () => {
    expect(settlementOutcome({ ok: true, errors: [], webhook: { ok: undefined } })).toEqual({ ok: true });
    expect(settlementOutcome({ ok: false, errors: ["Ann: send failed"] })).toEqual({
      ok: false,
      error: "Ann: send failed",
    });
    expect(
      settlementOutcome({ ok: true, errors: [], webhook: { ok: false, reason: "webhook responded 500" } }),
    ).toEqual({ ok: false, error: "webhook: webhook responded 500" });
  });
});
