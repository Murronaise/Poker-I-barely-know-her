import { describe, expect, it } from "vitest";
import { pickNextGame } from "./next-game";

const options = [
  { id: "b", game_date: "2027-01-02" },
  { id: "a", game_date: "2026-12-26" },
  { id: "old", game_date: "2026-12-19" },
];

describe("pickNextGame", () => {
  it("sorts upcoming dates and confirms nothing without a lock", () => {
    const { upcoming, confirmed } = pickNextGame(options, new Set(), new Set([null]), "2026-12-21");
    expect(upcoming.map((o) => o.id)).toEqual(["a", "b"]);
    expect(confirmed).toBeUndefined();
  });

  it("confirms a locked date, including next year's", () => {
    const { confirmed } = pickNextGame(options, new Set(["2027-01-02"]), new Set(), "2026-12-21");
    expect(confirmed?.id).toBe("b");
  });

  it("confirms a poll's confirmed option and ignores past locks", () => {
    const { confirmed } = pickNextGame(options, new Set(["2026-12-19"]), new Set(["a"]), "2026-12-21");
    expect(confirmed?.id).toBe("a");
  });
});
