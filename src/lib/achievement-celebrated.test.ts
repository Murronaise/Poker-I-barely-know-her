import { describe, expect, it } from "vitest";
import { uncelebrated, unlockKey } from "./achievement-celebrated";

describe("achievement-celebrated", () => {
  it("builds a case-insensitive key per game, player and achievement", () => {
    expect(unlockKey("g1", "Toby", "ace")).toBe("g1:toby:ace");
  });

  it("only returns unlocks not yet celebrated", () => {
    expect(uncelebrated(["a", "b", "c"], ["b"])).toEqual(["a", "c"]);
    expect(uncelebrated(["a"], ["a"])).toEqual([]);
  });
});
