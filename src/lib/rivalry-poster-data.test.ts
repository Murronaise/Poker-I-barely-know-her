import { describe, expect, it } from "vitest";
import type { HistoricalGame } from "./historical-games";
import { computeRivalryCardData } from "./rivalry-poster-data";

/** One game, players given as [name, net] pairs (buyIn fixed at £100). */
function mkGame(id: string, players: [string, number][]): HistoricalGame {
  return {
    id,
    date: id,
    duration: "1h",
    blinds: "",
    totalPot: 0,
    location: "",
    players: players.map(([name, net]) => ({ name, buyIn: 100, cashOut: 100 + net, food: 0 })),
  } as HistoricalGame;
}

describe("computeRivalryCardData", () => {
  // Toby ahead twice, Kai ahead once; Toby's net lead is £75.
  const games: HistoricalGame[] = [
    mkGame("g1", [["Toby", 25], ["Kai", -25]]),
    mkGame("g2", [["Toby", -15], ["Kai", 15]]),
    mkGame("g3", [["Toby", 35], ["Kai", -20]]),
    mkGame("g4", [["Toby", 10]]), // Toby only — not a shared game
  ];

  it("returns 'not-found' when a name doesn't resolve to a real player", () => {
    expect(computeRivalryCardData(games, "Toby", "Nobody")).toEqual({ ok: false, reason: "not-found" });
  });

  it("returns 'not-found' when both names resolve to the same player", () => {
    expect(computeRivalryCardData(games, "toby", "TOBY")).toEqual({ ok: false, reason: "not-found" });
  });

  it("returns 'not-enough-history' below the shared-games threshold", () => {
    const fewer = games.slice(0, 2); // only 2 shared games, threshold is 3
    const result = computeRivalryCardData(fewer, "Toby", "Kai");
    expect(result).toEqual({ ok: false, reason: "not-enough-history" });
  });

  it("resolves names case-insensitively and returns the full card data once the threshold is met", () => {
    const result = computeRivalryCardData(games, "toby", "kai");
    expect(result).toEqual({
      ok: true,
      data: {
        a: "Toby",
        b: "Kai",
        aNetPence: 4500,
        bNetPence: -3000,
        sharedGames: 3,
        aAhead: 2,
        bAhead: 1,
        netLeadPence: 7500,
        leader: "Toby",
        gamesLeader: "Toby",
      },
    });
  });

  it("respects a custom minShared override", () => {
    const fewer = games.slice(0, 2);
    expect(computeRivalryCardData(fewer, "Toby", "Kai", 2)).toMatchObject({ ok: true });
  });

  it("leaves leader null on a dead-even net lead, independently of who's ahead on games", () => {
    const evenGames: HistoricalGame[] = [
      mkGame("e1", [["Toby", 100], ["Kai", -100]]),
      mkGame("e2", [["Toby", -60], ["Kai", 60]]),
      mkGame("e3", [["Toby", -40], ["Kai", 40]]),
    ];
    const result = computeRivalryCardData(evenGames, "Toby", "Kai");
    expect(result).toMatchObject({
      ok: true,
      data: { aNetPence: 0, bNetPence: 0, netLeadPence: 0, leader: null, aAhead: 1, bAhead: 2, gamesLeader: "Kai" },
    });
  });
});
