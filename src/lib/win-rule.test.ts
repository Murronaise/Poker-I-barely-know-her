import { describe, expect, it } from "vitest";
import { isLoss, isWin } from "./win-rule";

describe("win rule: a win means net strictly above £0", () => {
  it("counts a profit as a win", () => {
    expect(isWin(0.01)).toBe(true);
    expect(isWin(25)).toBe(true);
  });

  it("does NOT count a break-even night as a win or a loss", () => {
    expect(isWin(0)).toBe(false);
    expect(isLoss(0)).toBe(false);
  });

  it("counts a loss as a loss and not a win", () => {
    expect(isLoss(-0.01)).toBe(true);
    expect(isWin(-0.01)).toBe(false);
  });

  it("treats floating-point dust either side of £0 as break-even", () => {
    const dust = 0.1 + 0.2 - 0.3; // 5.5e-17, not exactly 0
    expect(isWin(dust)).toBe(false);
    expect(isLoss(-dust)).toBe(false);
  });

  it("no amount is both a win and a loss", () => {
    for (const n of [-50, -0.01, -0.004, 0, 0.004, 0.01, 50]) {
      expect(isWin(n) && isLoss(n)).toBe(false);
    }
  });
});
