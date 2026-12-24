import { describe, it, expect } from "vitest";
import {
  addDaysIso,
  selectAutoConfirmDates,
  weekendKeyOf,
  type AutoConfirmRsvp,
} from "./auto-confirm";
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

describe("weekendKeyOf", () => {
  it("maps Fri/Sat/Sun/Mon to the Friday, other days to themselves", () => {
    expect(weekendKeyOf("2026-12-18")).toBe("2026-12-18"); // Fri
    expect(weekendKeyOf("2026-12-19")).toBe("2026-12-18"); // Sat
    expect(weekendKeyOf("2026-12-20")).toBe("2026-12-18"); // Sun
    expect(weekendKeyOf("2026-12-21")).toBe("2026-12-18"); // Mon
    expect(weekendKeyOf("2026-12-22")).toBe("2026-12-22"); // Tue
    expect(weekendKeyOf("2026-12-31")).toBe("2027-01-01"); // Thu before a bank holiday Friday
  });
  it("crosses month and year ends", () => {
    expect(weekendKeyOf("2027-01-02")).toBe("2027-01-01"); // Sat
    expect(weekendKeyOf("2027-01-03")).toBe("2027-01-01"); // Sun
    expect(weekendKeyOf("2026-03-01")).toBe("2026-02-27"); // Sun
  });
});

describe("selectAutoConfirmDates: one night per weekend", () => {
  it("never locks in New Year's Eve as well as the Saturday after", () => {
    const options = ["2026-12-31", "2027-01-01", "2027-01-02"].map((d) => ({ id: d, game_date: d }));
    const rsvps = [...votes("2026-12-31", "yes", 4), ...votes("2027-01-02", "yes", 5)];
    const base = { options, rsvps, today: "2026-12-28", threshold: 4 };
    expect(selectAutoConfirmDates({ ...base, confirmedDates: new Set() }).map((p) => p.date)).toEqual(["2027-01-02"]);
    expect(selectAutoConfirmDates({ ...base, confirmedDates: new Set(["2026-12-31"]) })).toEqual([]);
  });

  // Monday 14 Dec 2026: the window covers Fri 18, Sat 19 and Sun 20 Dec.
  const monday = "2026-12-14";
  const fri = { id: "fri", game_date: "2026-12-18" };
  const sat = { id: "sat", game_date: "2026-12-19" };
  const sun = { id: "sun", game_date: "2026-12-20" };

  function pickOn(
    day: string,
    options: { id: string; game_date: string }[],
    rsvps: AutoConfirmRsvp[],
    confirmed: string[] = [],
  ) {
    return selectAutoConfirmDates({
      options,
      rsvps,
      confirmedDates: new Set(confirmed),
      today: day,
      threshold: DEFAULT_MIN_PLAYERS,
    });
  }

  it("Fri and Sat both at quorum: only the one with most yes", () => {
    const r = pickOn(monday, [fri, sat], [...votes("fri", "yes", 4), ...votes("sat", "yes", 6)]);
    expect(r).toEqual([{ optionId: "sat", date: "2026-12-19", yes: 6 }]);
  });

  it("the same people voting yes on both nights: tie goes to the later night (I7)", () => {
    const r = pickOn(monday, [fri, sat], [...votes("fri", "yes", 5), ...votes("sat", "yes", 5)]);
    expect(r).toEqual([{ optionId: "sat", date: "2026-12-19", yes: 5 }]);
  });

  it("a tie goes to the later night even when options are listed out of order", () => {
    const r = pickOn(
      monday,
      [sun, sat, fri],
      [...votes("sun", "yes", 4), ...votes("sat", "yes", 4), ...votes("fri", "yes", 4)],
    );
    expect(r.map((p) => p.date)).toEqual(["2026-12-20"]);
  });

  it("a Saturday already confirmed blocks the Friday", () => {
    const rsvps = [...votes("fri", "yes", 8), ...votes("sat", "yes", 4)];
    expect(pickOn(monday, [fri, sat], rsvps, ["2026-12-19"])).toEqual([]);
  });

  it("a Friday already confirmed blocks the rest of the weekend, even once it is past", () => {
    const rsvps = [...votes("sat", "yes", 6), ...votes("sun", "yes", 6)];
    expect(pickOn("2026-12-19", [sat, sun], rsvps, ["2026-12-18"])).toEqual([]);
  });

  it("a confirmed night in one weekend does not block the next weekend", () => {
    const next = { id: "n", game_date: "2026-12-25" };
    const rsvps = [...votes("sat", "yes", 6), ...votes("n", "yes", 5)];
    const r = pickOn("2026-12-19", [sat, next], rsvps, ["2026-12-19"]);
    expect(r).toEqual([{ optionId: "n", date: "2026-12-25", yes: 5 }]);
  });

  it("two weekends in the window each confirm one night", () => {
    const opts = [
      { id: "s1", game_date: "2026-12-12" },
      { id: "u1", game_date: "2026-12-13" },
      fri,
    ];
    const rsvps = [...votes("s1", "yes", 4), ...votes("u1", "yes", 7), ...votes("fri", "yes", 4)];
    expect(pick(opts, rsvps).map((p) => p.date)).toEqual(["2026-12-13", "2026-12-18"]);
  });

  it("a Sunday before a bank-holiday Monday counts as the same weekend", () => {
    const rsvps = [...votes("sat", "yes", 4), ...votes("sun", "yes", 5)];
    expect(pickOn(monday, [sat, sun], rsvps)).toEqual([
      { optionId: "sun", date: "2026-12-20", yes: 5 },
    ]);
  });

  it("the best night needs quorum", () => {
    const r = pickOn(monday, [fri, sat], [...votes("fri", "yes", 3), ...votes("sat", "yes", 3)]);
    expect(r).toEqual([]);
  });

  it("a past night is never a candidate, so the remaining night can win", () => {
    const rsvps = [...votes("fri", "yes", 9), ...votes("sat", "yes", 4)];
    expect(pickOn("2026-12-19", [fri, sat], rsvps)).toEqual([
      { optionId: "sat", date: "2026-12-19", yes: 4 },
    ]);
  });

  it("waits when the best night is beyond the window instead of confirming a weaker one", () => {
    // Fri 11 Dec: window ends Fri 18 Dec, but Sat 19 Dec has more yes votes.
    const rsvps = [...votes("fri", "yes", 4), ...votes("sat", "yes", 7)];
    expect(pickOn("2026-12-11", [fri, sat], rsvps)).toEqual([]);
    // The next day Saturday is inside the window and wins.
    expect(pickOn("2026-12-12", [fri, sat], rsvps)).toEqual([
      { optionId: "sat", date: "2026-12-19", yes: 7 },
    ]);
  });
});

describe("selectAutoConfirmDates: cancelled dates", () => {
  const options = [
    { id: "fri", game_date: "2027-01-01" },
    { id: "sat", game_date: "2027-01-02" },
  ];
  const rsvps = ["a", "b", "c", "d"].flatMap((user_id) => [
    { poll_option_id: "sat", user_id, response: "yes" },
    ...(user_id === "d" ? [] : [{ poll_option_id: "fri", user_id, response: "yes" }]),
  ]);
  const input = { options, rsvps, confirmedDates: new Set<string>(), today: "2026-12-28", threshold: 3 };

  it("skips only the cancelled night, so another in that weekend can be picked", () => {
    expect(selectAutoConfirmDates({ ...input, cancelledDates: new Set(["2027-01-02"]) })).toEqual([
      { optionId: "fri", date: "2027-01-01", yes: 3 },
    ]);
  });

  it("picks nothing when every night with quorum is cancelled", () => {
    expect(
      selectAutoConfirmDates({ ...input, cancelledDates: new Set(["2027-01-01", "2027-01-02"]) }),
    ).toEqual([]);
  });
});
