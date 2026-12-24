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

describe("points nights on the boards", () => {
  const money: HistoricalGame[] = [
    { id: "m", date: "1 Dec 2026", duration: "2h 00m", blinds: "", location: "", totalPot: 40, players: [
      { name: "Ann", buyIn: 20, cashOut: 30, food: 0 }, { name: "Bob", buyIn: 20, cashOut: 10, food: 0 },
    ] },
  ];
  const night = { id: "p", playedAt: "2026-12-05T20:00:00Z", minutes: 60, location: "", startingChips: 1000, players: [
    { name: "Cat", stacks: 1, chips: 2000 }, { name: "Bob", stacks: 1, chips: 1000 }, { name: "Ann", stacks: 1, chips: 0, out: 1 },
  ] };
  it("add to the league and nights played, and to nothing else", () => {
    const before = computeLeaderboardCategories(money);
    const after = computeLeaderboardCategories(money, [night]);
    expect(after["the-league"].rows.map((r) => [r.player, r.value])).toEqual([["Ann", "3 pts"], ["Cat", "3 pts"], ["Bob", "3 pts"]]);
    expect(after["the-grinder"].rows.map((r) => [r.player, r.value])).toEqual([["Ann", "2"], ["Bob", "2"], ["Cat", "1"]]);
    for (const slug of Object.keys(before)) if (slug !== "the-league" && slug !== "the-grinder") expect(after[slug]).toEqual(before[slug]);
  });
});

describe("tournament nights on the boards", () => {
  // Bob went out 3rd but took three bounties, so he made more than Ann in 2nd.
  const cup = (id: string, order: string[]): HistoricalGame => ({
    ...night(id, "3h", { Ann: 1, Bob: 20, Cat: -21 }),
    tournament: { places: order.map((name, i) => ({ name, place: i + 1, knockOuts: 0 })) },
  });
  it("gives league points by place, not by money", () => {
    expect(rows("the-league", [cup("a", ["Cat", "Ann", "Bob"])])).toEqual([["Cat", "3 pts"], ["Ann", "2 pts"], ["Bob", "1 pt"]]);
  });
  it("counts wins, then top-three finishes", () => {
    expect(rows("the-silverware", [cup("b", ["Ann", "Bob", "Cat"]), cup("a", ["Ann", "Cat", "Bob"])])).toEqual([
      ["Ann", "2 wins"], ["Bob", "2 in the top 3"], ["Cat", "2 in the top 3"],
    ]);
  });
  it("stays empty until there's been a tournament", () => {
    expect(rows("the-silverware", [night("a", "3h", { Ann: 1, Bob: -1 })])).toEqual([]);
  });
});
