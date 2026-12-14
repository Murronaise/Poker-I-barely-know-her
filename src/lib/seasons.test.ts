import { describe, expect, it } from "vitest";
import {
  computeSeason,
  currentSeasonIds,
  gamesInSeason,
  isSeasonFinished,
  listSeasons,
  parseQuarterRouteParams,
  parseSeasonId,
  playerTrophies,
  seasonChampion,
  seasonStandings,
} from "./seasons";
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
const season = (id: string) => parseSeasonId(id)!;
const q4 = season("2026-Q4");

describe("seasons: ids and boundaries", () => {
  it("parses ids and rejects junk", () => {
    expect(parseSeasonId("2026-q4")?.id).toBe("2026-Q4");
    expect(parseSeasonId("2026")?.kind).toBe("year");
    expect(parseSeasonId("1999")).toBeNull();
    expect(parseSeasonId("2026-Q5")).toBeNull();
    expect(parseSeasonId(null)).toBeNull();
  });
  it("parseQuarterRouteParams accepts the wrap URL's two segments, any case", () => {
    expect(parseQuarterRouteParams("2026", "q4")?.id).toBe("2026-Q4");
    expect(parseQuarterRouteParams("2026", "Q4")?.id).toBe("2026-Q4");
    expect(parseQuarterRouteParams("2026", "q1")?.id).toBe("2026-Q1");
    expect(parseQuarterRouteParams("2026", "q5")).toBeNull();
    expect(parseQuarterRouteParams("2026", "4")).toBeNull();
    expect(parseQuarterRouteParams("2026", "year")).toBeNull();
    expect(parseQuarterRouteParams("not-a-year", "q4")).toBeNull();
  });
  it("one label per season: Q4 2026 with its months, years plain", () => {
    expect(q4.label).toBe("Q4 2026");
    expect(q4.months).toBe("Oct–Dec");
    expect(season("2026-Q1").label).toBe("Q1 2026");
    expect(season("2026-Q1").months).toBe("Jan–Mar");
    expect(season("2026").label).toBe("2026");
    expect(season("2026").months).toBeNull();
  });
  it("quarter start/end days", () => {
    expect([season("2026-Q1").start, season("2026-Q1").end]).toEqual(["2026-01-01", "2026-03-31"]);
    expect(season("2026-Q2").end).toBe("2026-06-30");
    expect(season("2026-Q3").end).toBe("2026-09-30");
    expect(q4.end).toBe("2026-12-31");
    expect(season("2026").end).toBe("2026-12-31");
  });
  it("games on boundary days land in the right quarter", () => {
    const games = [g("a", "2026-09-30", []), g("b", "2026-10-01", []), g("c", "2026-12-31", []), g("d", "2027-01-01", [])];
    expect(gamesInSeason(games, q4).map((x) => x.id)).toEqual(["b", "c"]);
    expect(gamesInSeason(games, season("2026-Q3")).map((x) => x.id)).toEqual(["a"]);
  });
  it("London time decides the day (BST and GMT)", () => {
    // 23:30 UTC on 30 Sep is 00:30 BST on 1 Oct: Q4.
    expect(currentSeasonIds(new Date("2026-09-30T23:30:00Z")).quarter).toBe("2026-Q4");
    expect(currentSeasonIds(new Date("2026-09-30T22:30:00Z")).quarter).toBe("2026-Q3");
    // Q4: 31 Dec 23:30 UTC is still 31 Dec; 1 Jan 00:30 UTC is 2027.
    expect(currentSeasonIds(new Date("2026-12-31T23:30:00Z")).quarter).toBe("2026-Q4");
    expect(currentSeasonIds(new Date("2027-01-01T00:30:00Z")).quarter).toBe("2027-Q1");
    // Late-night game stored as UTC timestamp counts as London day.
    const late = g("l", "2026-09-30T23:30:00Z", []);
    expect(gamesInSeason([late], q4)).toHaveLength(1);
  });
  it("a game crossing midnight on 31 Dec lands in the old year, not the new one", () => {
    // Game starts 31 Dec 23:30 GMT (London = UTC in December, no BST) and
    // would run past midnight into 1 Jan — but it's scored by its start
    // timestamp, so it belongs to 2026 / 2026-Q4, not 2027 / 2027-Q1.
    const lateOnNyeve = g("nye", "2026-12-31T23:30:00Z", [["Ann", 25, 60]]);
    // A game that actually starts after midnight belongs to the new year.
    const earlyOnNyd = g("nyd", "2027-01-01T00:30:00Z", [["Ann", 25, 10]]);

    expect(gamesInSeason([lateOnNyeve], q4).map((x) => x.id)).toEqual(["nye"]);
    expect(gamesInSeason([lateOnNyeve], season("2026")).map((x) => x.id)).toEqual(["nye"]);
    expect(gamesInSeason([lateOnNyeve], season("2027-Q1"))).toEqual([]);
    expect(gamesInSeason([lateOnNyeve], season("2027"))).toEqual([]);

    expect(gamesInSeason([earlyOnNyd], season("2027-Q1")).map((x) => x.id)).toEqual(["nyd"]);
    expect(gamesInSeason([earlyOnNyd], q4)).toEqual([]);

    // Both halves of New Year's Eve/Day are correctly split across the two
    // seasons in listSeasons and seasonStandings too.
    const games = [lateOnNyeve, earlyOnNyd];
    expect(listSeasons(games).map((s) => s.id)).toEqual(["2027", "2027-Q1", "2026", "2026-Q4"]);
    expect(seasonStandings(games, q4)).toHaveLength(1);
    expect(seasonStandings(games, q4)[0].net).toBe(35); // only the 31 Dec game
    expect(seasonStandings(games, season("2027-Q1"))[0].net).toBe(-15); // only the 1 Jan game
  });

  it("season finishes only after its last day", () => {
    expect(isSeasonFinished(q4, new Date("2026-12-31T12:00:00Z"))).toBe(false);
    expect(isSeasonFinished(q4, new Date("2027-01-01T00:30:00Z"))).toBe(true);
    expect(isSeasonFinished(season("2026-Q3"), new Date("2026-09-30T23:30:00Z"))).toBe(true); // 00:30 BST 1 Oct
  });
  it("listSeasons: year then its quarters, newest first", () => {
    const games = [g("a", "2026-11-01", []), g("b", "2026-02-01", []), g("c", "2025-07-01", [])];
    expect(listSeasons(games).map((s) => s.id)).toEqual(["2026", "2026-Q4", "2026-Q1", "2025", "2025-Q3"]);
  });
});

describe("standings", () => {
  const games = [
    g("1", "2026-10-02", [["Ann", 25, 60], ["Bob", 25, 0], ["Cat", 25, 15]]),
    g("2", "2026-10-09", [["Ann", 25, 10], ["Bob", 25, 40], ["Dan", 25, 0]]),
  ];
  it("ranks by net with nights, wins and best night", () => {
    const s = seasonStandings(games, q4);
    expect(s.map((r) => [r.rank, r.player, r.net, r.nights, r.wins, r.bestNight])).toEqual([
      [1, "Ann", 20, 2, 1, 35],
      [2, "Cat", -10, 1, 0, -10], // same net as Bob, fewer nights
      [3, "Bob", -10, 2, 1, 15],
      [4, "Dan", -25, 1, 0, -25],
    ]);
  });
  it("ties on net go to fewer nights, then best night, then name", () => {
    const tie = [
      g("1", "2026-10-02", [["Zed", 25, 35], ["Amy", 25, 15], ["Bea", 25, 35]]),
      g("2", "2026-10-09", [["Zed", 25, 15], ["Amy", 25, 35]]),
    ];
    // Zed net 0 (2 nights), Amy net 0 (2 nights), Bea +10 (1 night).
    const s = seasonStandings(tie, q4);
    expect(s[0].player).toBe("Bea");
    // Amy and Zed: equal net, equal nights, equal best night (10) -> name.
    expect(s.slice(1).map((r) => r.player)).toEqual(["Amy", "Zed"]);
    const fewer = [
      g("1", "2026-10-02", [["Mo", 25, 30], ["Lo", 25, 20]]),
      g("2", "2026-10-09", [["Mo", 25, 20], ["Lo", 25, 30]]),
      g("3", "2026-10-16", [["Mo", 25, 25]]),
    ];
    // Mo: +5-5+0 = 0 over 3; Lo: -5+5 = 0 over 2 -> Lo ranks higher.
    expect(seasonStandings(fewer, q4).map((r) => r.player)).toEqual(["Lo", "Mo"]);
  });
  it("matches names case-insensitively, using the latest casing", () => {
    const s = seasonStandings(
      [g("1", "2026-10-02", [["ann", 25, 30]]), g("2", "2026-10-09", [["Ann", 25, 30]])],
      q4,
    );
    expect(s).toHaveLength(1);
    expect(s[0].player).toBe("Ann");
    expect(s[0].nights).toBe(2);
  });
  it("food is not part of net", () => {
    const gm = g("1", "2026-10-02", [["Ann", 25, 30]]);
    gm.players[0].food = 20;
    expect(seasonStandings([gm], q4)[0].net).toBe(5);
  });
});

describe("champion", () => {
  it("needs >= 2 nights and net > 0", () => {
    const games = [
      g("1", "2026-10-02", [["Big", 25, 125], ["Reg", 25, 30], ["Lose", 25, 0]]),
      g("2", "2026-10-09", [["Reg", 25, 40], ["Lose", 25, 10]]),
    ];
    const s = seasonStandings(games, q4);
    expect(s[0].player).toBe("Big");
    expect(s[0].eligible).toBe(false);
    expect(seasonChampion(s)?.player).toBe("Reg"); // 1 night wonder skipped
  });
  it("nobody in profit with 2 nights -> no champion; breaking even is not a win", () => {
    const games = [
      g("1", "2026-10-02", [["A", 25, 25], ["B", 25, 25]]),
      g("2", "2026-10-09", [["A", 25, 25.004], ["B", 25, 24.996]]),
    ];
    expect(seasonChampion(seasonStandings(games, q4))).toBeNull();
    expect(seasonChampion([])).toBeNull();
  });
  it("computeSeason and playerTrophies only credit finished seasons", () => {
    const games = [
      g("1", "2026-10-02", [["Ann", 25, 60], ["Bob", 25, -10 + 25]]),
      g("2", "2026-10-09", [["Ann", 25, 30], ["Bob", 25, 20]]),
    ];
    const during = new Date("2026-11-01T12:00:00Z");
    const after = new Date("2027-01-02T12:00:00Z");
    expect(computeSeason(games, q4, during)).toMatchObject({ gameCount: 2, finished: false });
    expect(computeSeason(games, q4, during).champion?.player).toBe("Ann");
    expect(playerTrophies(games, "ann", during)).toEqual([]);
    expect(playerTrophies(games, "ann", after).map((t) => t.season.id)).toEqual(["2026", "2026-Q4"]);
    expect(playerTrophies(games, "Bob", after)).toEqual([]);
  });
});
