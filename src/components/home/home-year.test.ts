import { describe, expect, it } from "vitest";
import { computeLifetimeStats, standing } from "./lifetime-stats";
import type { HistoricalGame } from "@/lib/historical-games";
import { leadAfter, leadGap, runningTotal, yearOnHome } from "./home-year";

const night = (date: string, nets: Record<string, number>): HistoricalGame => ({
  id: date, date, duration: "4h 00m", blinds: "", totalPot: 20, location: "",
  players: Object.entries(nets).map(([name, net]) => ({ name, buyIn: 10, cashOut: 10 + net, food: 0 })),
});
const games = [night("4 Dec 2026", { Ann: 0.1, Bob: -0.1 }), night("1 May 2026", { Ann: 0.2, Cat: -0.2 }), night("31 Dec 2020", { Bob: 5, Ann: -5 })];

describe("yearOnHome", () => {
  it("shows the last year with a night in it when this one has none yet", () => {
    const y = yearOnHome(games, new Date("2027-01-01T12:00:00Z"));
    expect(y.year).toBe(2026);
    expect(y.nights.map((g) => g.id)).toEqual(["1 May 2026", "4 Dec 2026"]);
  });
  it("adds up in whole pence and keeps people who missed a night where they were", () => {
    const { table } = yearOnHome(games, new Date("2026-12-10T12:00:00Z"));
    expect(table.map((p) => [p.name, p.net])).toEqual([["Ann", 30], ["Bob", -10], ["Cat", -20]]);
    expect(table[2].after).toEqual([0, -20, -20]);
    expect(leadAfter(table, 2) + leadGap(table, 2)).toBe("Ann leads by 40");
  });
  it("counts a name typed with different capitals as one person", () => {
    const { table } = yearOnHome([night("1 May 2026", { kai: 1 }), night("4 Dec 2026", { Kai: 2 })], new Date("2026-12-10T12:00:00Z"));
    expect(table).toEqual([{ name: "Kai", net: 300, after: [0, 100, 300] }]);
  });
  it("copes with no nights at all", () => {
    expect(yearOnHome([], new Date()).table).toEqual([]);
  });
});

it("runningTotal only counts nights they played", () => {
  expect(runningTotal([games[2], games[1], games[0]], "Bob")).toEqual([0, 500, 490]);
});

it("standing says who's next, to the penny", () => {
  const stats = computeLifetimeStats(games);
  expect(standing("Bob", stats)).toBe("1st of 3, £5.10 clear of Cat");
  expect(standing("Cat", stats)).toBe("2nd of 3, £5.10 behind Bob");
  expect(standing("Nobody", stats)).toBeNull();
});
