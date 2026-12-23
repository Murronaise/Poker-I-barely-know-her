import { describe, expect, it } from "vitest";
import { DEFAULT_CHIP_SET, type ChipDenom } from "./chip-count";
import { chipsToHandOut } from "./chips-to-hand-out";

const counts = (r: ReturnType<typeof chipsToHandOut>) => Object.fromEntries(r.chips.map((c) => [c.denom.id, c.count]));
const worth = (r: ReturnType<typeof chipsToHandOut>) => r.chips.reduce((s, c) => s + c.count * c.denom.pence, 0);
const chip = (id: string, pence: number): ChipDenom => ({ id, label: id, color: "#fff", pence });

describe("chipsToHandOut", () => {
  it("makes the usual £25 with small change and a few big ones", () => {
    const r = chipsToHandOut(DEFAULT_CHIP_SET, 2500, 8);
    expect(counts(r)).toEqual({ white: 10, red: 10, green: 8, blue: 8, black: 5 });
    expect(r.shortPence).toBe(0);
  });

  it("adds up for every ordinary buy-in", () => {
    for (const pounds of [5, 10, 12.5, 20, 25, 30, 40, 50, 100, 200]) {
      const r = chipsToHandOut(DEFAULT_CHIP_SET, pounds * 100, 6);
      expect(worth(r)).toBe(pounds * 100);
      expect(r.shortPence).toBe(0);
    }
  });

  it("never hands out more chips than there are", () => {
    const owned = { white: 50, red: 40, green: 30, blue: 100, black: 60 };
    const r = chipsToHandOut(DEFAULT_CHIP_SET, 2500, 8, owned);
    for (const c of r.chips) expect(c.count * 8).toBeLessThanOrEqual(owned[c.denom.id as keyof typeof owned]);
    expect(worth(r)).toBe(2500);
  });

  it("says how much it can't make when there aren't enough", () => {
    const r = chipsToHandOut(DEFAULT_CHIP_SET, 2500, 10, { white: 10, red: 10, green: 10, blue: 10, black: 10 });
    expect(worth(r)).toBe(380);
    expect(r.shortPence).toBe(2120);
  });

  it("goes without small change if that's the only way to make it exactly", () => {
    const r = chipsToHandOut([chip("five", 500), chip("three", 300)], 1100, 4);
    expect(worth(r)).toBe(1100);
  });

  it("copes with a chip worth nothing, or more than the buy-in", () => {
    const r = chipsToHandOut([chip("dealer", 0), chip("pound", 100), chip("big", 5000)], 1000, 4);
    expect(counts(r)).toEqual({ pound: 10 });
    expect(chipsToHandOut([chip("big", 5000)], 1000, 4)).toEqual({ chips: [], shortPence: 1000 });
    expect(chipsToHandOut(DEFAULT_CHIP_SET, 0, 4)).toEqual({ chips: [], shortPence: 0 });
  });
});
