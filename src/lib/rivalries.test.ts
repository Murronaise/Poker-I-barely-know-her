import { describe, expect, it } from "vitest";
import { compareNets } from "./rivalries";

describe("compareNets", () => {
  it("treats float noise as level", () => {
    expect(compareNets(0.1 + 0.2, 0.3)).toBe(0);
    expect(compareNets(1, 0.99)).toBe(1);
    expect(compareNets(-1, 0)).toBe(-1);
  });
});
