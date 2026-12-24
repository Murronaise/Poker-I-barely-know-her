import { describe, expect, it } from "vitest";
import { TV_RANKS, drawnRank, parseTvCode } from "./tv-code";

describe("the five cards on a TV", () => {
  it("has all thirteen, once each", () => {
    expect(TV_RANKS).toHaveLength(13);
    expect(new Set(TV_RANKS).size).toBe(13);
  });

  it("prints the ten as 10", () => {
    expect([...TV_RANKS].map(drawnRank).join(" ")).toBe("2 3 4 5 6 7 8 9 10 J Q K A");
  });

  it.each([
    ["K742A", "K742A"],
    ["tjqka", "TJQKA"],
  ])("takes %s", (typed, code) => expect(parseTvCode(typed)).toBe(code));

  it.each(["K742", "K742AA", "K742K", "K741A", "K74 A", "10JQK", "", null, undefined, 74215, ["K", "7", "4", "2", "A"]])(
    "refuses %j",
    (value) => expect(parseTvCode(value)).toBeNull(),
  );
});
