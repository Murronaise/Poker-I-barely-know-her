import { describe, expect, it } from "vitest";
import { blurredDisc, blurredStripe } from "./soft-glow";

describe("blurredStripe", () => {
  it("is full inside a wide stripe, half at its edges and gone well outside", () => {
    expect(blurredStripe(0, 400, 60)).toBeCloseTo(1, 3);
    expect(blurredStripe(200, 400, 60)).toBeCloseTo(0.5, 3);
    expect(blurredStripe(-200, 400, 60)).toBeCloseTo(0.5, 3);
    expect(blurredStripe(200 + 60 * 1.55, 400, 60)).toBeLessThan(0.002);
  });
  it("never reaches full strength across a stripe narrower than the blur", () => {
    // Within half the blur's spread of the middle: 38.3% of a bell curve.
    expect(blurredStripe(0, 30, 60)).toBeCloseTo(0.383, 3);
  });
});

describe("blurredDisc", () => {
  it("matches the exact answer in the middle", () => {
    for (const [r, blur] of [[118, 66], [29, 28], [24, 30]]) {
      expect(blurredDisc(0, r, blur)).toBeCloseTo(1 - Math.exp(-(r ** 2) / (2 * (blur / 2) ** 2)), 3);
    }
  });
  it("only fades on the way out, and is a little under half at the edge", () => {
    const out = [0, 20, 60, 100, 118, 140, 170, 220].map((d) => blurredDisc(d, 118, 66));
    expect(out).toEqual([...out].sort((a, b) => b - a));
    expect(out[4]).toBeGreaterThan(0.4);
    expect(out[4]).toBeLessThan(0.5);
    expect(out[7]).toBeLessThan(0.002);
  });
});
