import { describe, expect, it } from "vitest";
import type { HistoricalGame } from "./historical-games";
import { resultOfGame, resultOfPointsNight } from "./night-result";
import { nameList, wonWords } from "./winner-words";

const game = (players: [string, number, number][], guests: [string, number, number][] = []) => {
  const list = (rows: [string, number, number][]) => rows.map(([name, buyIn, cashOut]) => ({ name, buyIn, cashOut, food: 5 }));
  return { id: "g1", players: list(players), guests: list(guests) } as unknown as HistoricalGame;
};
const night = (players: object[]) =>
  ({ id: "p1", playedAt: "2027-01-02T20:00:00Z", startingChips: 1000, players }) as unknown as Parameters<typeof resultOfPointsNight>[0];

describe("who won the night", () => {
  it("names the biggest winner, leaving food out", () => {
    expect(resultOfGame(game([["Kai", 25, 73.79], ["Toby", 25, 0]]))).toEqual({
      winners: ["Kai"],
      won: "+£48.79",
      href: "/games/history/g1",
    });
  });
  it("shares it when they're level to the penny", () => {
    const r = resultOfGame(game([["Kai", 25, 35.1], ["Toby", 20, 30.1], ["Harry", 30, 10]]));
    expect(r?.winners).toEqual(["Kai", "Toby"]);
    expect(r?.won).toBe("+£10.10 each");
  });
  it("counts a guest", () => {
    expect(resultOfGame(game([["Kai", 25, 0]], [["Dave", 25, 50]]))?.winners).toEqual(["Dave"]);
  });
  it("has nobody when everyone broke even", () => {
    expect(resultOfGame(game([["Kai", 25, 25], ["Toby", 25, 25]]))).toBeNull();
  });
  it("gives points for a points night, and links to its page", () => {
    expect(
      resultOfPointsNight(night([{ name: "Kai", stacks: 1, chips: 2000 }, { name: "Toby", stacks: 1, chips: 0, out: 1 }])),
    ).toEqual({ winners: ["Kai"], won: "2 points", href: "/games/points/p1" });
  });
  it("gives a guest's chips instead of points", () => {
    expect(
      resultOfPointsNight(night([{ name: "Dave", stacks: 1, chips: 2000, guest: true }, { name: "Toby", stacks: 1, chips: 0, out: 1 }]))?.won,
    ).toBe("2,000 chips");
  });
  it("puts names together", () => {
    expect(nameList([])).toBe("");
    expect(nameList(["A", "B", "C"])).toBe("A, B and C");
    expect(wonWords(["A"])).toBe("A won the night");
    expect(wonWords(["A", "B"])).toBe("A and B shared it");
  });
});
