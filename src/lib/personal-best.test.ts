import { describe, expect, it } from "vitest";
import type { HistoricalGame } from "./historical-games";
import { personalBests } from "./personal-best";

const game = (id: string, players: [string, number, number][]): HistoricalGame => ({
  id,
  date: "1 Dec 2026",
  duration: "4h 00m",
  blinds: "£0.25/£0.50",
  totalPot: 0,
  location: "Home",
  players: players.map(([name, buyIn, cashOut]) => ({ name, buyIn, cashOut, food: 0 })),
});

describe("personalBests", () => {
  const earlier = [game("a", [["Toby", 10, 25], ["Sam", 10, 4]])];

  it("flags a win bigger than the player's previous best", () => {
    const res = personalBests(game("b", [["Toby", 10, 30], ["Sam", 10, 0]]), earlier);
    expect(res).toEqual([{ player: "Toby", netPence: 2000, previousBestPence: 1500 }]);
  });

  it("does not flag a tie with the previous best", () => {
    expect(personalBests(game("b", [["Toby", 10, 25]]), earlier)).toEqual([]);
  });

  it("does not flag a smaller win, a loss or a break-even night", () => {
    const g = game("b", [["Toby", 10, 20], ["Sam", 10, 10], ["Alex", 10, 5]]);
    expect(personalBests(g, [...earlier, game("c", [["Alex", 10, 12]])])).toEqual([]);
  });

  it("counts a first win after only losing nights", () => {
    const res = personalBests(game("b", [["Sam", 10, 12]]), earlier);
    expect(res).toEqual([{ player: "Sam", netPence: 200, previousBestPence: 0 }]);
  });

  it("ignores a player's very first game", () => {
    expect(personalBests(game("b", [["New", 10, 50]]), earlier)).toEqual([]);
  });

  it("ignores the game itself and matches names case-insensitively", () => {
    const res = personalBests(game("b", [["toby", 10, 30]]), [...earlier, game("b", [["Toby", 10, 99]])]);
    expect(res).toHaveLength(1);
  });

  it("works in whole pence without float drift", () => {
    const res = personalBests(game("b", [["Toby", 10.1, 25.3]]), [game("a", [["Toby", 10, 25.1]])]);
    expect(res[0].netPence).toBe(1520);
  });
});
