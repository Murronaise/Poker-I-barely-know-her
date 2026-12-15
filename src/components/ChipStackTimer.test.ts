import { describe, expect, it } from "vitest";
import { chipsRemaining } from "./ChipStackTimer";

describe("chipsRemaining", () => {
  it("is a full stack at the start of a level", () => {
    expect(chipsRemaining(100)).toBe(10);
  });
  it("loses chips from the top as time drains", () => {
    expect(chipsRemaining(55)).toBe(6);
    expect(chipsRemaining(10)).toBe(1);
  });
  it("keeps one chip while any time is left, none once expired", () => {
    expect(chipsRemaining(0.5)).toBe(1);
    expect(chipsRemaining(0)).toBe(0);
    expect(chipsRemaining(NaN)).toBe(0);
  });
});
