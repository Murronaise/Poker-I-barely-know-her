import { describe, expect, it } from "vitest";
import { averageDuration, busiestWeekday } from "./session-habits";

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
