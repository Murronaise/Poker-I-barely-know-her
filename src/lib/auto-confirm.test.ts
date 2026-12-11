import { describe, it, expect } from "vitest";
import { addDaysIso, selectAutoConfirmDates, type AutoConfirmRsvp } from "./auto-confirm";
import { DEFAULT_MIN_PLAYERS } from "./polls";

const today = "2026-12-11";

function votes(optionId: string, response: string, n: number, prefix = "u"): AutoConfirmRsvp[] {
  return Array.from({ length: n }, (_, i) => ({
    poll_option_id: optionId,
    user_id: `${prefix}${i}`,
    response,
  }));
}

function pick(
  options: { id: string; game_date: string }[],
  rsvps: AutoConfirmRsvp[],
  confirmed: string[] = [],
) {
  return selectAutoConfirmDates({
    options,
    rsvps,
    confirmedDates: new Set(confirmed),
    today,
    threshold: DEFAULT_MIN_PLAYERS,
  });
}

describe("addDaysIso", () => {
  it("crosses month and year ends", () => {
    expect(addDaysIso("2026-12-11", 7)).toBe("2026-12-18");
    expect(addDaysIso("2026-12-28", 7)).toBe("2027-01-04");
    expect(addDaysIso("2028-02-27", 3)).toBe("2028-03-01");
  });
});

describe("selectAutoConfirmDates", () => {
  it("threshold is 4", () => {
    expect(DEFAULT_MIN_PLAYERS).toBe(4);
  });

  it("confirms a date within 7 days with 4 yes", () => {
    const opts = [{ id: "a", game_date: "2026-12-12" }];
    expect(pick(opts, votes("a", "yes", 4))).toEqual([
      { optionId: "a", date: "2026-12-12", yes: 4 },
    ]);
  });

  it("includes today and exactly 7 days out", () => {
    const opts = [
      { id: "t", game_date: today },
      { id: "s", game_date: "2026-12-18" },
    ];
    const r = pick(opts, [...votes("t", "yes", 4), ...votes("s", "yes", 5)]);
    expect(r.map((p) => p.date)).toEqual([today, "2026-12-18"]);
  });

  it("does not confirm with 3 yes", () => {
    const opts = [{ id: "a", game_date: "2026-12-12" }];
    expect(pick(opts, votes("a", "yes", 3))).toEqual([]);
  });

  it("does not confirm a date that is already confirmed", () => {
    const opts = [{ id: "a", game_date: "2026-12-12" }];
    expect(pick(opts, votes("a", "yes", 6), ["2026-12-12"])).toEqual([]);
  });

  it("does not confirm a date 8 days out", () => {
    const opts = [{ id: "a", game_date: "2026-12-19" }];
    expect(pick(opts, votes("a", "yes", 8))).toEqual([]);
  });

  it("does not confirm past dates", () => {
    const opts = [{ id: "a", game_date: "2026-12-10" }];
    expect(pick(opts, votes("a", "yes", 8))).toEqual([]);
  });

  it("maybe (and no) votes don't count", () => {
    const opts = [{ id: "a", game_date: "2026-12-12" }];
    const rsvps = [
      ...votes("a", "yes", 3, "y"),
      ...votes("a", "maybe", 5, "m"),
      ...votes("a", "no", 2, "n"),
    ];
    expect(pick(opts, rsvps)).toEqual([]);
  });

  it("counts unique yes voters across options on the same date, once per date", () => {
    const opts = [
      { id: "a", game_date: "2026-12-12" },
      { id: "b", game_date: "2026-12-12" },
    ];
    const rsvps = [
      ...votes("a", "yes", 2, "x"),
      ...votes("b", "yes", 2, "z"),
      ...votes("b", "yes", 2, "x"), // same people again: not double-counted
    ];
    expect(pick(opts, rsvps)).toEqual([{ optionId: "a", date: "2026-12-12", yes: 4 }]);
  });
});
