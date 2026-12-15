// B12: every feature that works out stats must agree with every other one.
// These run the SAME games through leaderboards, season standings, the home
// dashboard's lifetime stats, the share-image totals and the badges, and check
// they all give the same answer for "how many wins" and "who is this player".

import { describe, expect, it } from "vitest";
import { computeLeaderboardCategories } from "./leaderboard-data";
import { parseSeasonId, seasonStandings } from "./seasons";
import { computeLifetimeStats } from "../components/home/lifetime-stats";
import { aggregatePlayers } from "./og-data";
import { evaluatePlayerAchievements } from "./achievements";
import { aliasMapFromRows, applyAliasesToGames } from "./player-aliases";
import type { HistoricalGame } from "./historical-games";

const g = (id: string, playedAt: string, players: [string, number, number][]): HistoricalGame => ({
  id,
  date: playedAt,
  playedAt,
  duration: "3h",
  blinds: "",
  totalPot: 0,
  location: "",
  players: players.map(([name, buyIn, cashOut]) => ({ name, buyIn, cashOut, food: 0 })),
});

const q4 = parseSeasonId("2026-Q4")!;

// Ann: win, break-even, loss, win  -> 2 wins from 4 nights (50%).
// Bob: break-even x4               -> 0 wins from 4 nights (0%).
// Cat: loss, loss, loss, win       -> 1 win from 4 nights (25%).
// Games are most-recent-first, like the real app.
const games: HistoricalGame[] = [
  g("4", "2026-10-23", [["Ann", 20, 30], ["Bob", 20, 20], ["Cat", 20, 35]]),
  g("3", "2026-10-16", [["Ann", 20, 10], ["Bob", 20, 20], ["Cat", 20, 10]]),
  g("2", "2026-10-09", [["Ann", 20, 20], ["Bob", 20, 20], ["Cat", 20, 5]]),
  g("1", "2026-10-02", [["Ann", 20, 40], ["Bob", 20, 20], ["Cat", 20, 15]]),
];

const expectedWins: Record<string, number> = { Ann: 2, Bob: 0, Cat: 1 };

describe("one shared win rule across features", () => {
  it("season standings count wins as nights strictly above £0", () => {
    const wins = Object.fromEntries(seasonStandings(games, q4).map((r) => [r.player, r.wins]));
    expect(wins).toEqual(expectedWins);
  });

  it("the home dashboard's win rate agrees", () => {
    for (const p of computeLifetimeStats(games)) {
      expect(p.winRate).toBe(Math.round((100 * expectedWins[p.name]) / 4));
    }
  });

  it("the share-image / profile-card totals agree", () => {
    for (const a of aggregatePlayers(games)) expect(a.wins).toBe(expectedWins[a.name]);
  });

  it("the leaderboards' win rate agrees (a break-even night is not a win)", () => {
    const rows = computeLeaderboardCategories(games)["overall-leader"].rows;
    for (const r of rows) {
      expect(r.winRate).toBe(`${Math.round((100 * expectedWins[r.player]) / 4)}%`);
    }
    // Bob never won a night, so he must not show 100% (the old >= 0 rule).
    expect(rows.find((r) => r.player === "Bob")?.winRate).toBe("0%");
  });

  it("badges: break-even nights do not build a win streak", () => {
    const hat = evaluatePlayerAchievements("Bob", games).find((a) => a.id === "hat-trick");
    expect(hat?.unlocked).toBe(false);
  });
});

describe("a name merge reaches every feature", () => {
  // "Tobby" is a typo of "Toby". Toby: +10, then Tobby: +10, +10 -> 3 wins.
  const typoGames: HistoricalGame[] = [
    g("3", "2026-10-23", [["Tobby", 20, 30], ["Kai", 20, 10]]),
    g("2", "2026-10-16", [["Tobby", 20, 30], ["Kai", 20, 10]]),
    g("1", "2026-10-09", [["Toby", 20, 30], ["Kai", 20, 10]]),
  ];
  const aliases = aliasMapFromRows([{ alias_lower: "tobby", canonical_name: "Toby" }]);
  const merged = applyAliasesToGames(typoGames, aliases);

  it("without the merge, Toby and Tobby are two people (the old bug)", () => {
    const names = seasonStandings(typoGames, q4).map((r) => r.player).sort();
    expect(names).toEqual(["Kai", "Tobby", "Toby"]);
  });

  it("seasons see one Toby", () => {
    const standings = seasonStandings(merged, q4);
    expect(standings.map((r) => r.player).sort()).toEqual(["Kai", "Toby"]);
    const toby = standings.find((r) => r.player === "Toby")!;
    expect([toby.net, toby.nights, toby.wins]).toEqual([30, 3, 3]);
  });

  it("leaderboards see one Toby", () => {
    const rows = computeLeaderboardCategories(merged)["overall-leader"].rows;
    expect(rows.filter((r) => r.player.toLowerCase().startsWith("tob"))).toHaveLength(1);
  });

  it("the home dashboard and share images see one Toby", () => {
    expect(computeLifetimeStats(merged).filter((p) => p.name.startsWith("Tob"))).toHaveLength(1);
    expect(aggregatePlayers(merged).filter((p) => p.name.startsWith("Tob"))).toHaveLength(1);
  });

  it("badges count the typo'd nights toward Toby", () => {
    const first = evaluatePlayerAchievements("Toby", merged).find((a) => a.id === "hat-trick");
    expect(first?.unlocked).toBe(true); // 3 wins in a row across both spellings
    const split = evaluatePlayerAchievements("Toby", typoGames).find((a) => a.id === "hat-trick");
    expect(split?.unlocked).toBe(false);
  });

  it("the original games are untouched, so money screens keep the written names", () => {
    expect(typoGames[0].players[0].name).toBe("Tobby");
  });
});
