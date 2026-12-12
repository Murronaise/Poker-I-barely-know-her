import { describe, expect, it } from "vitest";
import { formatGameDate, gameDateKey, londonWallTimeToDate, parseGameDate } from "./format";

const day = (s: string) => parseGameDate(s)!;

describe("londonWallTimeToDate: BST/GMT changeovers", () => {
  it("20:00 London is 20:00Z in winter and 19:00Z in summer", () => {
    expect(londonWallTimeToDate(day("2026-12-05")).toISOString()).toBe("2026-12-05T20:00:00.000Z");
    expect(londonWallTimeToDate(day("2026-07-04")).toISOString()).toBe("2026-07-04T19:00:00.000Z");
  });

  it("spring changeover: clocks go forward on Sun 29 Mar 2026", () => {
    expect(londonWallTimeToDate(day("2026-03-28")).toISOString()).toBe("2026-03-28T20:00:00.000Z");
    expect(londonWallTimeToDate(day("2026-03-29")).toISOString()).toBe("2026-03-29T19:00:00.000Z");
  });

  it("autumn changeover: clocks go back on Sun 25 Oct 2026", () => {
    expect(londonWallTimeToDate(day("2026-10-24")).toISOString()).toBe("2026-10-24T19:00:00.000Z");
    expect(londonWallTimeToDate(day("2026-10-25")).toISOString()).toBe("2026-10-25T20:00:00.000Z");
  });

  it("always reads back as the same London calendar day", () => {
    for (const d of ["2026-01-01", "2026-03-28", "2026-03-29", "2026-03-30", "2026-10-24", "2026-10-25", "2026-12-31", "2027-01-01"]) {
      for (const hour of [0, 1, 12, 20, 23]) {
        const instant = londonWallTimeToDate(day(d), hour, 0);
        expect(gameDateKey(instant)).toBe(d);
      }
    }
  });
});

describe("London day of an instant", () => {
  it("00:30 BST is already the next London day (23:30Z)", () => {
    expect(formatGameDate(new Date("2026-08-29T23:30:00Z"))).toBe("30 Aug 2026");
  });
  it("00:30 GMT on 1 Jan is 2027", () => {
    expect(gameDateKey(new Date("2027-01-01T00:30:00Z"))).toBe("2027-01-01");
  });
});
