import { describe, expect, it } from "vitest";
import type { HistoricalGame } from "./historical-games";
import { computeLeaderboardCategories } from "./leaderboard-data";

const night = (id: string, duration: string, nets: Record<string, number>): HistoricalGame => ({
  id, date: id, duration, blinds: "", totalPot: 0, location: "",
  players: Object.entries(nets).map(([name, net]) => ({ name, buyIn: 100, cashOut: 100 + net, food: 0 })),
});
const rows = (slug: string, games: HistoricalGame[]) =>
  computeLeaderboardCategories(games)[slug].rows.map((r) => [r.player, r.value]);

describe("Top of the League", () => {
  it("gives a point for turning up, and one for everyone you finish above", () => {
    expect(rows("the-league", [night("a", "3h", { Ann: 30, Bob: 5, Cat: -35 })])).toEqual([
      ["Ann", "3 pts"], ["Bob", "2 pts"], ["Cat", "1 pt"],
    ]);
  });
  it("doesn't count finishing level as finishing above", () => {
    expect(rows("the-league", [night("a", "3h", { Ann: 20, Bob: -10, Cat: -10 })])).toEqual([
      ["Ann", "3 pts"], ["Bob", "1 pt"], ["Cat", "1 pt"],
    ]);
  });
  it("takes no notice of how much was won", () => {
    const games = [
      night("c", "3h", { Ann: -500, Bob: 500 }),
      night("b", "3h", { Ann: 1, Bob: -1 }),
      night("a", "3h", { Ann: 1, Bob: -1 }),
    ];
    expect(rows("the-league", games)).toEqual([["Ann", "5 pts"], ["Bob", "4 pts"]]);
  });
});

describe("Meter's Running", () => {
  it("divides the money by the hours, and needs three timed nights", () => {
    const games = [
      night("d", "2h 30m", { Ann: 25, Cat: -25 }),
      night("c", "5h", { Ann: -10, Bob: 10 }),
      night("b", "2h 30m", { Ann: 25, Bob: -25 }),
    ];
    expect(rows("the-hourly", games)).toEqual([["Ann", "+£4.00"]]);
  });
  it("leaves out nights nobody timed", () => {
    const timed = ["a", "b", "c"].map((id) => night(id, "4h", { Ann: 20, Bob: -20 }));
    expect(rows("the-hourly", [night("z", "", { Ann: 900, Bob: -900 }), night("y", "0h 00m", { Ann: 900, Bob: -900 }), ...timed])).toEqual([
      ["Ann", "+£5.00"], ["Bob", "−£5.00"],
    ]);
  });
});
