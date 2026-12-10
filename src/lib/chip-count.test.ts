import { describe, expect, it } from "vitest";
import {
  DEFAULT_CHIP_SET,
  fromPence,
  hasCounts,
  parseChipCountState,
  parseChipSet,
  stackPence,
  toPence,
  formatPence,
} from "./chip-count";

describe("pence conversion", () => {
  it("avoids float drift", () => {
    expect(toPence(0.1 + 0.2)).toBe(30);
    expect(toPence(19.99)).toBe(1999);
    expect(fromPence(1999)).toBe(19.99);
  });
  it("round-trips whole pence", () => {
    for (const p of [0, 1, 10, 99, 2500, 123456]) expect(toPence(fromPence(p))).toBe(p);
  });
  it("formatPence", () => {
    expect(formatPence(2500)).toBe("£25.00");
  });
});

describe("stackPence", () => {
  it("totals chips by denomination", () => {
    // 10 white (100p) + 5 red (100p) + 2 blue (100p) + 3 green (300p) + 1 black (500p)
    expect(stackPence(DEFAULT_CHIP_SET, { white: 10, red: 5, blue: 2, green: 3, black: 1 })).toBe(1100);
  });
  it("is 0 for missing row, empty row", () => {
    expect(stackPence(DEFAULT_CHIP_SET, undefined)).toBe(0);
    expect(stackPence(DEFAULT_CHIP_SET, {})).toBe(0);
  });
  it("ignores counts for chips no longer in the set", () => {
    expect(stackPence(DEFAULT_CHIP_SET, { white: 1, purple: 100 })).toBe(10);
  });
  it("is exact in pence for awkward values", () => {
    const set = [{ id: "a", label: "a", color: "#fff", pence: 10 }, { id: "b", label: "b", color: "#000", pence: 20 }];
    expect(stackPence(set, { a: 1, b: 1 })).toBe(30);
  });
  it("balance vs pot: stacks summing to the pot leave zero difference", () => {
    const potPence = toPence(25 + 25 + 50);
    const stacks: Record<string, number>[] = [
      { white: 50, red: 25, blue: 20, green: 10 }, // 500+500+1000+1000 = 3000
      { black: 4 }, // 2000
      { black: 3, green: 25, blue: 20 }, // 1500+2500+1000 = 5000
    ];
    const total = stacks.reduce((sum, r) => sum + stackPence(DEFAULT_CHIP_SET, r), 0);
    expect(total).toBe(10000);
    expect(total - potPence).toBe(0);
  });
  it("balance vs pot: a missing chip shows as a negative difference", () => {
    const total = stackPence(DEFAULT_CHIP_SET, { black: 4 }) + stackPence(DEFAULT_CHIP_SET, { black: 4 });
    expect(total - toPence(50)).toBe(-1000);
  });
});

describe("hasCounts", () => {
  it("detects entered counts", () => {
    expect(hasCounts(undefined)).toBe(false);
    expect(hasCounts({})).toBe(false);
    expect(hasCounts({ white: 0 })).toBe(true);
  });
});

describe("parsers", () => {
  it("parseChipSet accepts defaults, rejects bad sets", () => {
    expect(parseChipSet(DEFAULT_CHIP_SET)).toEqual(DEFAULT_CHIP_SET);
    expect(parseChipSet([])).toBeNull();
    expect(parseChipSet("x")).toBeNull();
    expect(parseChipSet([{ ...DEFAULT_CHIP_SET[0] }, { ...DEFAULT_CHIP_SET[0] }])).toBeNull();
    expect(parseChipSet([{ ...DEFAULT_CHIP_SET[0], pence: -1 }])).toBeNull();
    expect(parseChipSet([{ ...DEFAULT_CHIP_SET[0], pence: NaN }])).toBeNull();
  });
  it("parseChipSet rounds fractional pence", () => {
    expect(parseChipSet([{ ...DEFAULT_CHIP_SET[0], pence: 10.4 }])?.[0].pence).toBe(10);
  });
  it("parseChipCountState drops invalid counts", () => {
    const s = parseChipCountState({
      set: DEFAULT_CHIP_SET,
      counts: { Ann: { white: 3, red: -1, blue: 1.5, green: "2" }, Bob: null },
    });
    expect(s?.counts).toEqual({ Ann: { white: 3 } });
    expect(parseChipCountState({ set: [] })).toBeNull();
    expect(parseChipCountState(null)).toBeNull();
  });
});
