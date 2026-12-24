import { describe, expect, it } from "vitest";
import { summarizeLiveGameDiff } from "./live-game-diff";
import type { LiveGameSnapshot } from "./live-game-store";

const sam = { name: "Sam", buyIn: 20, foodSpend: 0, cashOut: null };
const table = (...players: LiveGameSnapshot["players"]): LiveGameSnapshot => ({
  v: 3,
  players,
  events: [],
  timer: { maxTime: 1200, timeLeft: 1200, isRunning: false },
  blinds: { smallBlind: 1, bigBlind: 2, blindLevel: 1 },
});

describe("summarizeLiveGameDiff", () => {
  it("says nothing about anyone who's the same on both, whatever the capitals", () => {
    expect(summarizeLiveGameDiff(table(sam), table({ ...sam, name: "SAM" }))).toEqual([]);
  });

  it("gives both sides of a buy-in, a cash-out, a bust and a food bill", () => {
    const diff = (a: object, b: object) => summarizeLiveGameDiff(table({ ...sam, ...a }), table({ ...sam, ...b }));
    expect(diff({ buyIn: 45 }, {})).toEqual([{ player: "Sam", here: "£45 in", there: "£20 in" }]);
    expect(diff({}, { cashOut: 35.5 })).toEqual([{ player: "Sam", here: "£20 in", there: "£20 in, out with £35.50" }]);
    expect(diff({ cashOut: 0 }, {})[0].here).toBe("£20 in, bust");
    expect(diff({ foodSpend: 4 }, {})).toEqual([{ player: "Sam", here: "£20 in, £4 food", there: "£20 in, £0 food" }]);
  });

  it("points out someone who's only on one phone", () => {
    expect(summarizeLiveGameDiff(table(sam), table(sam, { ...sam, name: "Jake" }))).toEqual([
      { player: "Jake", here: "Not playing", there: "£20 in" },
    ]);
  });
});
