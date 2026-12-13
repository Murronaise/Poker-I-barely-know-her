import { describe, expect, it } from "vitest";
import { findNearMissName } from "./name-similarity";

describe("findNearMissName", () => {
  it("excludes an exact match (that's a different, already-handled case)", () => {
    expect(findNearMissName("Toby", ["Toby", "Marcus"])).toBeNull();
    // Case/whitespace-insensitive exact match should also be excluded.
    expect(findNearMissName(" toby ", ["Toby"])).toBeNull();
  });

  it("fires on a true near-miss typo of an existing name", () => {
    expect(findNearMissName("Tobby", ["Toby", "Marcus"])).toBe("Toby");
    expect(findNearMissName("Marcu", ["Toby", "Marcus"])).toBe("Marcus");
  });

  it("does not fire for short names that are only coincidentally close", () => {
    // "Kai" and "Jai" are genuinely different people one edit apart, but
    // both are below the minimum length for a nudge.
    expect(findNearMissName("Kai", ["Jai"])).toBeNull();
    expect(findNearMissName("Jai", ["Kai", "Jay"])).toBeNull();
  });

  it("does not fire for a clearly different name", () => {
    expect(findNearMissName("Marcus", ["Toby", "Steven", "Priya"])).toBeNull();
  });

  it("returns null for an empty candidate list or empty input", () => {
    expect(findNearMissName("Tobby", [])).toBeNull();
    expect(findNearMissName("", ["Toby"])).toBeNull();
  });

  it("picks the closest candidate when more than one is within range", () => {
    expect(findNearMissName("Tobby", ["Toby", "Tobyy"])).toBe("Toby");
  });
});
