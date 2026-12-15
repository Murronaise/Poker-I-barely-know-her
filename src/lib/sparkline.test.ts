import { describe, expect, it } from "vitest";
import { padSparklineTrend, sparklineMode } from "./sparkline";

describe("padSparklineTrend", () => {
  it("leaves a 1-session trend alone (no invented zero sessions)", () => {
    expect(padSparklineTrend([25])).toEqual([25]);
  });

  it("leaves a 2-session trend alone", () => {
    expect(padSparklineTrend([25, 10])).toEqual([25, 10]);
  });

  it("pads a 3-session trend to 6 points with leading zeros", () => {
    expect(padSparklineTrend([5, 10, 15])).toEqual([0, 0, 0, 5, 10, 15]);
  });

  it("leaves a full 6-session trend unchanged", () => {
    expect(padSparklineTrend([1, 2, 3, 4, 5, 6])).toEqual([1, 2, 3, 4, 5, 6]);
  });

  it("does not mutate the input array", () => {
    const input = [5, 10, 15];
    padSparklineTrend(input);
    expect(input).toEqual([5, 10, 15]);
  });
});

describe("sparklineMode", () => {
  it("draws nothing for no data", () => {
    expect(sparklineMode([])).toBe("none");
    expect(sparklineMode(null)).toBe("none");
    expect(sparklineMode(undefined)).toBe("none");
  });

  it("draws a single dot for one point", () => {
    expect(sparklineMode([25])).toBe("dot");
    expect(sparklineMode([-40])).toBe("dot");
  });

  it("draws a plain line for two points", () => {
    expect(sparklineMode([25, 10])).toBe("line");
    expect(sparklineMode([0, 0])).toBe("line");
  });

  it("draws the full area for three or more points", () => {
    expect(sparklineMode([1, 2, 3])).toBe("area");
    expect(sparklineMode([0, 0, 0, 5, 10, 15])).toBe("area");
  });
});

// A 1-session player on the Players page: their trend, padded or not, has
// to resolve to a single dot, never the old filled wedge.
describe("one-session player trend end to end", () => {
  it("resolves to a dot, not an area", () => {
    const trend = padSparklineTrend([42.5]);
    expect(sparklineMode(trend)).toBe("dot");
  });
});
