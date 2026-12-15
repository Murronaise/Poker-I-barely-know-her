import { describe, expect, it } from "vitest";
import { isBreakEven, isLoss, isWin } from "./win-rule";

describe("win rule: a win means net strictly above £0", () => {
  it("counts a profit as a win", () => {
    expect(isWin(0.01)).toBe(true);
    expect(isWin(25)).toBe(true);
  });

  it("does NOT count a break-even night as a win or a loss", () => {
    expect(isWin(0)).toBe(false);
    expect(isLoss(0)).toBe(false);
    expect(isBreakEven(0)).toBe(true);
  });

  it("counts a loss as a loss and not a win", () => {
    expect(isLoss(-0.01)).toBe(true);
    expect(isWin(-0.01)).toBe(false);
    expect(isBreakEven(-0.01)).toBe(false);
  });

  it("treats floating-point dust either side of £0 as break-even", () => {
    const dust = 0.1 + 0.2 - 0.3; // 5.5e-17, not exactly 0
    expect(isWin(dust)).toBe(false);
    expect(isLoss(-dust)).toBe(false);
    expect(isBreakEven(dust)).toBe(true);
  });

  it("every amount is exactly one of win, loss or break-even", () => {
    for (const n of [-50, -0.01, -0.004, 0, 0.004, 0.01, 50]) {
      const flags = [isWin(n), isLoss(n), isBreakEven(n)].filter(Boolean);
      expect(flags).toHaveLength(1);
    }
  });
});
