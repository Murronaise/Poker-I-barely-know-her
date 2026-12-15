import { describe, it, expect } from "vitest";
import { tomorrowStart, isSnoozed } from "./owe-chip-snooze";

describe("owe chip snooze", () => {
  it("tomorrowStart is the next local midnight", () => {
    const t = new Date(tomorrowStart(new Date(2026, 11, 15, 21, 30)));
    expect([t.getFullYear(), t.getMonth(), t.getDate(), t.getHours(), t.getMinutes()]).toEqual([2026, 11, 16, 0, 0]);
  });

  it("rolls over month and year ends", () => {
    const t = new Date(tomorrowStart(new Date(2026, 11, 31, 10, 0)));
    expect([t.getFullYear(), t.getMonth(), t.getDate()]).toEqual([2027, 0, 1]);
  });

  it("is snoozed only until the deadline", () => {
    expect(isSnoozed(1000, 999)).toBe(true);
    expect(isSnoozed(1000, 1000)).toBe(false);
    expect(isSnoozed(null, 5)).toBe(false);
    expect(isSnoozed(NaN, 5)).toBe(false);
  });
});
