import { describe, expect, it } from "vitest";
import { computeLifetimeStats, computeMetrics } from "./lifetime-stats";
import { computeLeaderboardCategories } from "@/lib/leaderboard-data";
import type { HistoricalGame } from "@/lib/historical-games";

/** One night per result for each player, listed newest first like the app. */
function nights(results: Record<string, number[]>): HistoricalGame[] {
  const count = Math.max(...Object.values(results).map((r) => r.length));
  return Array.from({ length: count }, (_, i) => ({
    id: String(i),
    date: `night ${i}`,
    duration: "3h",
    blinds: "",
    totalPot: 0,
    location: "",
    players: Object.entries(results)
      .filter(([, nets]) => i < nets.length)
      .map(([name, nets]) => ({ name, buyIn: 100, cashOut: 100 + nets[i], food: 0 })),
  })).reverse();
}

const record = (wins: number, total: number, win = 10) =>
  Array.from({ length: total }, (_, i) => (i < wins ? win : -10));

const sharkCard = (games: HistoricalGame[]) =>
  computeMetrics(computeLifetimeStats(games), games).find((c) => c.categorySlug === "the-shark")!;

describe("dashboard award cards agree with the leaderboards", () => {
  it("ranks 12/19 above 5/8 even though both round to 63%", () => {
    // Ann has the bigger profit, which used to win the rounded "tie".
    const games = nights({ Ann: record(5, 8, 100), Bob: record(12, 19) });
    const card = sharkCard(games);
    expect(card.player).toBe("Bob");
    expect(card.player).toBe(computeLeaderboardCategories(games)["the-shark"].rows[0].player);
    expect(card.runnerUp).toEqual({ name: "Ann", value: "63%" });
    expect(card.lead).toBe("+<1% over runner-up");
  });

  it("breaks a real tie the same way as the board", () => {
    const games = nights({ Zed: record(2, 4), Amy: record(2, 4) });
    const boards = computeLeaderboardCategories(games);
    for (const card of computeMetrics(computeLifetimeStats(games), games)) {
      expect(card.player).toBe(boards[card.categorySlug].rows[0].player);
    }
    expect(sharkCard(games).lead).toBe("tied — Amy biggest profit");
  });
});
