import { describe, expect, it } from "vitest";
import { averageDuration, busiestWeekday, firstYear, nightsByWeekday, weekdayIndex, everyNight } from "./session-habits";

describe("averageDuration", () => {
  it("averages the recorded lengths", () => {
    expect(averageDuration([{ duration: "2h 30m" }, { duration: "4h 00m" }])).toBe("3h 15m");
  });
  it("leaves out nights with no usable length", () => {
    expect(averageDuration([{ duration: "3h 00m" }, { duration: "" }, { duration: "0h 00m" }])).toBe("3h 00m");
    expect(averageDuration([{ duration: "unknown" }])).toBeNull();
    expect(averageDuration([])).toBeNull();
  });
});

describe("firstYear", () => {
  it("is the year of the earliest night, whatever order they come in", () => {
    expect(firstYear([{ date: "4 Dec 2026" }, { date: "31 Dec 2020" }, { date: "1 May 2026" }])).toBe(2020);
  });
  it("is null when there are no nights, or no readable dates", () => {
    expect(firstYear([])).toBeNull();
    expect(firstYear([{ date: "soon" }])).toBeNull();
  });
});

describe("nightsByWeekday", () => {
  it("counts Monday first and Sunday last", () => {
    // Friday, Saturday, Friday, Sunday.
    const games = [{ date: "4 Dec 2026" }, { date: "29 Aug 2026" }, { date: "1 May 2026" }, { date: "1 Mar 2026" }];
    expect(nightsByWeekday(games)).toEqual([0, 0, 0, 0, 2, 1, 1]);
    expect(nightsByWeekday(games)[weekdayIndex("Friday")]).toBe(2);
  });
  it("puts each day in its place", () => {
    expect(["Monday", "Friday", "Sunday"].map(weekdayIndex)).toEqual([0, 4, 6]);
  });
});

describe("busiestWeekday", () => {
  it("counts nights by weekday", () => {
    // 4 Dec 2026 and 1 May 2026 are Fridays; 29 Aug 2026 is a Saturday.
    expect(busiestWeekday([{ date: "4 Dec 2026" }, { date: "29 Aug 2026" }, { date: "1 May 2026" }])).toEqual({
      day: "Friday",
      nights: 2,
    });
  });
  it("gives a tie to the most recent day", () => {
    expect(busiestWeekday([{ date: "29 Aug 2026" }, { date: "1 May 2026" }])?.day).toBe("Saturday");
  });
  it("returns null with nothing to count", () => {
    expect(busiestWeekday([])).toBeNull();
  });
});

describe("everyNight", () => {
  it("puts points nights in among the money ones, newest first", () => {
    const games = [{ date: "4 Dec 2026" }, { date: "1 May 2026" }];
    expect(everyNight(games, ["2026-12-26", "2026-08-29"]).map((n) => n.date)).toEqual(["2026-12-26", "4 Dec 2026", "2026-08-29", "1 May 2026"]);
    expect(everyNight(games, [])).toBe(games);
  });
});
