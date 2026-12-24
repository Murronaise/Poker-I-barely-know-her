import { describe, expect, it } from "vitest";
import type { HistoricalGame } from "./historical-games";
import { historicalGames } from "./historical-games";
import { computeLeaderboardCategories } from "./leaderboard-data";
import { formatMoneyPence } from "./money";
import { replayFrames, replayNights, replayScale, replayStepMs } from "./standings-replay";

const game = (id: string, nets: Record<string, number>): HistoricalGame => ({
  id, date: id, duration: "3h", blinds: "", totalPot: 0, location: "",
  players: Object.entries(nets).map(([name, net]) => ({ name, buyIn: 100, cashOut: 100 + net, food: 0 })),
});
/** Oldest first here, for reading; the app keeps them newest first. */
const frames = (...games: HistoricalGame[]) => replayFrames(replayNights([...games].reverse()));

describe("the standings replay", () => {
  it("adds up night by night, oldest first", () => {
    const [one, two] = frames(game("a", { Kai: 20, Ben: -20 }), game("b", { Kai: -30, Ben: 30 }));
    expect(one.rows.map((r) => [r.player, r.total, r.change])).toEqual([["Kai", 2000, 2000], ["Ben", -2000, -2000]]);
    expect(two.rows.map((r) => [r.player, r.total, r.moved])).toEqual([["Ben", 1000, 1], ["Kai", -1000, -1]]);
  });
  it("leaves people out until their first night, and marks who sat one out", () => {
    const [one, two] = frames(game("a", { Kai: 10, Ben: -10 }), game("b", { Kai: 5, Joe: -5 }));
    expect(one.rows.some((r) => r.player === "Joe")).toBe(false);
    expect(two.rows.find((r) => r.player === "Ben")).toMatchObject({ change: null, total: -1000 });
    expect(two.rows.find((r) => r.player === "Joe")).toMatchObject({ moved: 0 });
  });
  it("counts one person once, however their name was typed", () => {
    const [, two] = frames(game("a", { kai: 10, Ben: -10 }), game("b", { Kai: 10, Ben: -10 }));
    expect(two.rows.map((r) => [r.player, r.total])).toEqual([["Kai", 2000], ["Ben", -2000]]);
  });
  it("says the biggest thing that happened", () => {
    const said = frames(
      game("a", { Kai: 20, Ben: 5, Joe: -25 }),
      game("b", { Kai: 10, Ben: 0, Joe: -10 }),
      game("c", { Kai: -30, Ben: 40, Joe: -10 }),
      game("d", { Ben: -5, Joe: 5, Sam: 0 }),
      game("e", { Ben: -10, Zed: 90, Joe: -80 }),
    ).map((f) => f.headline);
    expect(said).toEqual([
      "Kai wins the first one",
      "Kai pulls further ahead",
      "Ben takes the lead",
      "Sam's first night",
      "Zed turns up and goes straight to the top",
    ]);
  });
  it("ends exactly where the Rich List stands", () => {
    const last = replayFrames(replayNights(historicalGames)).at(-1)!;
    const board = computeLeaderboardCategories(historicalGames)["overall-leader"].rows;
    expect(last.rows.map((r) => [r.player, formatMoneyPence(r.total, { signed: true })])).toEqual(board.map((r) => [r.player, r.value]));
  });
  it("keeps one scale with zero on it, and doesn't drag on", () => {
    expect(replayScale(frames(game("a", { Kai: 20, Ben: 5 })))).toEqual({ low: 0, high: 2000 });
    expect(replayScale(frames(game("a", { Kai: 0 }))).high).toBeGreaterThan(0);
    expect(replayStepMs(7)).toBe(2400);
    expect(replayStepMs(50)).toBe(800);
    expect(replayStepMs(500)).toBe(650);
  });
  it("copes with no nights", () => expect(replayFrames([])).toEqual([]));
});
