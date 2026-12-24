import { describe, it, expect } from "vitest";
import { computePosterResult, demoGame, majorityOf } from "./game-poster-data";
import type { HistoricalGame } from "./historical-games";
import { THE_USUAL } from "./groups/settings";

const ADMIN_PLAYER = THE_USUAL.banker;

const game = (players: [string, number, number?][]): HistoricalGame =>
  ({
    id: "g",
    date: "5 Dec 2026",
    duration: "4h 00m",
    blinds: "",
    totalPot: 0,
    location: "",
    players: players.map(([name, net, food = 0]) => ({ name, buyIn: 20, cashOut: 20 + net, food })),
  }) as unknown as HistoricalGame;

describe("majorityOf", () => {
  it("is more than half", () => {
    expect([0, 1, 2, 3, 4, 5, 6, 7].map(majorityOf)).toEqual([0, 1, 2, 2, 3, 3, 4, 4]);
  });
});

describe("computePosterResult", () => {
  it("never lists or counts the host as a loser", () => {
    const r = computePosterResult(game([[ADMIN_PLAYER, -10], ["Kai", 15], ["Ben", -5]]), new Set());
    expect(r.losers.map((p) => p.name)).toEqual(["Ben"]);
    expect(r.owing).toBe(1);
    expect(r.threshold).toBe(1);
  });
  it("keeps the host off the break-even list", () => {
    const r = computePosterResult(game([[ADMIN_PLAYER, 0], ["Sam", 0], ["Kai", 5], ["Ben", -5]]), new Set());
    expect(r.evens.map((p) => p.name)).toEqual(["Sam"]);
  });
  it("uses the poker net (no food share), like Standings", () => {
    // Won £3 at poker but owes £8 food: still a poker winner, ranked by £3.
    const r = computePosterResult(game([["Tony", 3, 8], ["Kai", 5], ["Ben", -2, 6]]), new Set());
    expect(r.winners.map((p) => [p.name, p.net])).toEqual([["Kai", 5], ["Tony", 3]]);
    expect(r.losers.map((p) => [p.name, p.net])).toEqual([["Ben", -2]]);
  });
  it("ranks winners by poker net and excludes break-even", () => {
    const r = computePosterResult(game([["A", 10, 30], ["B", 20], ["C", 0, 5], ["D", -4]]), new Set());
    expect(r.winners.map((p) => p.name)).toEqual(["B", "A"]);
  });
  it("counts paid losers against the majority", () => {
    const { game: g, settled } = demoGame();
    const r = computePosterResult(g, settled);
    expect([r.paidCount, r.owing, r.threshold, r.reached]).toEqual([2, 5, 3, false]);
    expect(r.evens).toEqual([]); // the host broke even and is left off
  });
});
