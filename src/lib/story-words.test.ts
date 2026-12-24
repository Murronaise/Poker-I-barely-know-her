import { describe, expect, it } from "vitest";
import { howManyTimes, playedFor } from "./story-words";

describe("story words", () => {
  it("counts the way you'd say it", () => {
    expect([1, 2, 3].map(howManyTimes)).toEqual(["Once", "Twice", "3 times"]);
  });
  it("says how long someone lasted", () => {
    expect([1, 45, 60, 120, 125].map(playedFor)).toEqual(["1 minute", "45 minutes", "1 hour", "2 hours", "2h 5m"]);
  });
});
