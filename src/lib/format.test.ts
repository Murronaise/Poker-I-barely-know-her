import { afterEach, describe, expect, it, vi } from "vitest";
import { clockTime, dayAndTime, formatGameDate, gameDateKey, londonWallTimeToDate, nightStarts, parseGameDate, todayUk } from "./format";

const day = (s: string) => parseGameDate(s)!;

describe("nightStarts", () => {
  it("goes by the UK clock, winter and summer", () => {
    expect(nightStarts("2027-01-29", "19:30:00").toISOString()).toBe("2027-01-29T19:30:00.000Z");
    expect(nightStarts("2027-07-02", "19:30:00").toISOString()).toBe("2027-07-02T18:30:00.000Z");
  });
});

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

describe("todayUk", () => {
  // The JS runtime's own "local" timezone is forced via process.env.TZ,
  // set before any Date API in the test body runs — the documented vitest
  // approach, since this repo has no prior convention for faking TZ (grepped
  // *.test.ts for TZ/setSystemTime: no hits). "Now" is faked with
  // vi.setSystemTime so each case can pin a specific instant.
  const originalTz = process.env.TZ;

  afterEach(() => {
    vi.useRealTimers();
    process.env.TZ = originalTz;
  });

  function readBack(d: Date): string {
    const pad = (n: number) => n.toString().padStart(2, "0");
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  }

  it("returns the UK calendar day, not the UTC day, near midnight during BST", () => {
    // A Vercel-style server: process TZ is UTC (no DST), so unguarded local
    // getters on a raw `new Date()` would read the UTC day. 23:30 UTC on
    // 15 Jul 2026 is 00:30 BST (UTC+1) on 16 Jul — the two days disagree.
    process.env.TZ = "UTC";
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-07-15T23:30:00.000Z"));

    expect(readBack(todayUk())).toBe("2026-07-16");
  });

  it("still returns the UK day when the runtime's own local timezone is neither UTC nor London", () => {
    // Honolulu (UTC-10, no DST): same instant as above reads back as
    // 15 Jul there too — proving the UK answer isn't just "whatever the
    // process's local getters happen to say" for this instant.
    process.env.TZ = "Pacific/Honolulu";
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-07-15T23:30:00.000Z"));

    expect(readBack(todayUk())).toBe("2026-07-16");
  });

  it("matches the UTC day outside BST, when London is on GMT (UTC+0)", () => {
    process.env.TZ = "UTC";
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-12-14T23:30:00.000Z"));

    expect(readBack(todayUk())).toBe("2026-12-14");
  });
});

describe("clockTime", () => {
  it("is the time in London, summer and winter", () => {
    expect(clockTime("2026-12-24T19:30:00Z")).toBe("7:30pm");
    expect(clockTime("2026-07-03T23:05:00Z")).toBe("12:05am");
    expect(clockTime(new Date("2026-12-24T12:00:00Z"))).toBe("12:00pm");
    expect(clockTime("nonsense")).toBe("");
  });
});

describe("dayAndTime", () => {
  it("adds the year only when it isn't this one", () => {
    const now = new Date("2026-12-24T12:00:00Z");
    expect(dayAndTime("2026-07-03T23:05:00Z", now)).toBe("4 Jul, 12:05am");
    expect(dayAndTime("2025-12-31T21:00:00Z", now)).toBe("31 Dec 2025, 9:00pm");
    expect(dayAndTime("nonsense", now)).toBe("");
  });
});
