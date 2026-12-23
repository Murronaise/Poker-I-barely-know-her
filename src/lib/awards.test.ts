import { describe, expect, it } from "vitest";
import { computeAwards, computeQuarterAwards, estimateRebuys, rebuysFor, standardBuyIn, type AwardId } from "./awards";
import type { HistoricalGame } from "./historical-games";
import { parseSeasonId } from "./seasons";

const g = (id: string, playedAt: string, players: [string, number, number][]): HistoricalGame => ({
  id,
  date: `date ${id}`,
  playedAt,
  duration: "3h",
  blinds: "",
  totalPot: 0,
  location: "",
  players: players.map(([name, buyIn, cashOut]) => ({ name, buyIn, cashOut, food: 0 })),
});
const NOW_DONE = new Date("2027-01-05T12:00:00Z");
const NOW_LIVE = new Date("2026-11-15T12:00:00Z");
const run = (games: HistoricalGame[], now = NOW_DONE) => computeAwards(games, 2026, now);
const get = (games: HistoricalGame[], id: AwardId, now = NOW_DONE) =>
  run(games, now).awards.find((a) => a.id === id);

describe("rebuy estimate", () => {
  it("rebuysFor cases", () => {
    expect(rebuysFor(25, 25)).toBe(0);
    expect(rebuysFor(35, 25)).toBe(1);
    expect(rebuysFor(50, 25)).toBe(1);
    expect(rebuysFor(55, 25)).toBe(2);
    expect(rebuysFor(100, 25)).toBe(3);
    expect(rebuysFor(10, 20)).toBe(0);
  });
  it("standard buy-in is the mode, ties to the smaller", () => {
    const game = g("a", "2026-05-01", [["A", 25, 0], ["B", 25, 0], ["C", 50, 0], ["D", 0, 0]]);
    expect(standardBuyIn(game)).toBe(25);
    expect(standardBuyIn(g("b", "2026-05-01", [["A", 20, 0], ["B", 50, 0]]))).toBe(20);
    expect(estimateRebuys(game)).toEqual([0, 0, 1, 0]);
  });
});

describe("computeAwards", () => {
  it("empty input gives no awards", () => {
    expect(run([])).toEqual({ year: 2026, gameCount: 0, awards: [] });
  });

  it("biggest winner, merged case-insensitively with latest casing", () => {
    const games = [
      g("2", "2026-02-01", [["JAKE", 20, 50], ["Tom", 20, 10]]),
      g("1", "2026-01-01", [["jake", 20, 40], ["Tom", 20, 30]]),
    ];
    const a = get(games, "biggest-winner")!;
    expect(a.player).toBe("JAKE");
    expect(a.value).toBe(50);
    expect(a.stat).toBe("+£50.00");
    expect(a.detail).toBe("across 2 nights");
  });

  it("no biggest winner when everyone loses; other years ignored", () => {
    const games = [
      g("1", "2026-01-01", [["A", 20, 10], ["B", 20, 0]]),
      g("2", "2025-01-01", [["A", 20, 90]]),
    ];
    const night = run(games);
    expect(night.gameCount).toBe(1);
    expect(night.awards.find((x) => x.id === "biggest-winner")).toBeUndefined();
    expect(get(games, "luckiest-night")).toBeUndefined();
  });

  it("biggest winner tie: fewer nights, then name", () => {
    const games = [
      g("1", "2026-01-01", [["Zed", 20, 40], ["Amy", 20, 30]]),
      g("2", "2026-01-08", [["Amy", 20, 30]]),
      g("3", "2026-01-15", [["Bob", 20, 40]]),
    ];
    expect(get(games, "biggest-winner")!.player).toBe("Bob");
    const tie = [g("1", "2026-01-01", [["Zed", 20, 40], ["Amy", 20, 40]])];
    expect(get(tie, "biggest-winner")!.player).toBe("Amy");
  });

  it("Q4 champion vs leader depends on now; omitted without a champion", () => {
    const games = [
      g("1", "2026-10-01", [["A", 20, 40], ["B", 20, 10]]),
      g("2", "2026-11-01", [["A", 20, 30], ["B", 20, 10]]),
    ];
    const done = get(games, "season-champion", NOW_DONE)!;
    expect(done.title).toBe("Q4 2026 Champion");
    expect(done.player).toBe("A");
    expect(done.stat).toBe("+£30.00");
    expect(done.detail).toBe("2 nights in Oct–Dec");
    expect(get(games, "season-champion", NOW_LIVE)!.title).toBe("Q4 2026 Leader");
    expect(get([g("1", "2026-05-01", [["A", 20, 40]])], "season-champion")).toBeUndefined();
  });

  it("luckiest night uses the display date", () => {
    const games = [
      g("1", "2026-01-01", [["A", 20, 60], ["B", 20, 30]]),
      g("2", "2026-02-01", [["B", 20, 70]]),
    ];
    const a = get(games, "luckiest-night")!;
    expect(a.player).toBe("B");
    expect(a.value).toBe(50);
    expect(a.detail).toBe("date 2");
  });

  it("most improved: halves, odd middle night to second half, min 4 nights", () => {
    // Nets: -10, -10, +5 (middle), +15, +15 -> first -10, second (5+15+15)/3 = 11.666..
    const nets = [-10, -10, 5, 15, 15];
    const games = nets.map((n, i) => g(String(i), `2026-03-0${i + 1}`, [["Ann", 20, 20 + n]]));
    const a = get(games, "most-improved")!;
    expect(a.player).toBe("Ann");
    expect(a.value).toBeCloseTo(11.6667 + 10, 3);
    expect(a.stat).toBe("+£21.67 a night");
    expect(a.detail).toBe("from −£10.00 to +£11.67 per night");
    expect(get(games.slice(0, 3), "most-improved")).toBeUndefined();
    // Getting worse is not improved.
    const worse = [10, 10, -10, -10].map((n, i) => g(String(i), `2026-03-0${i + 1}`, [["Ann", 20, 20 + n]]));
    expect(get(worse, "most-improved")).toBeUndefined();
  });

  it("iron man: most nights, tie to higher net", () => {
    const games = [
      g("1", "2026-01-01", [["A", 20, 10], ["B", 20, 30], ["C", 20, 20]]),
      g("2", "2026-01-08", [["A", 20, 10], ["B", 20, 30]]),
      g("3", "2026-01-15", [["C", 20, 20]]),
    ];
    const a = get(games, "iron-man")!;
    expect(a.player).toBe("B");
    expect(a.stat).toBe("2 nights");
    expect(a.detail).toBe("out of 3 nights");
  });

  it("rebuy royalty: totals, tie on money topped up, singular", () => {
    const games = [
      g("1", "2026-01-01", [["A", 25, 0], ["B", 25, 0], ["C", 25, 0], ["D", 60, 0]]),
      g("2", "2026-01-08", [["A", 25, 0], ["B", 25, 0], ["C", 25, 0], ["D", 25, 0]]),
    ];
    const a = get(games, "most-rebuys")!;
    expect(a.player).toBe("D");
    expect(a.stat).toBe("2 rebuys");
    expect(a.detail).toBe("£35.00 topped up");
    const tie = [g("1", "2026-01-01", [["A", 25, 0], ["B", 25, 0], ["C", 35, 0], ["D", 50, 0], ["E", 25, 0]])];
    const t = get(tie, "most-rebuys")!;
    expect(t.player).toBe("D");
    expect(t.stat).toBe("1 rebuy");
    expect(get([g("1", "2026-01-01", [["A", 25, 0], ["B", 25, 0]])], "most-rebuys")).toBeUndefined();
  });

  it("comeback kid: climb from the lowest running total", () => {
    // Running: -20, -30, -10, +10 -> low -30, final +10, climb 40
    const nets = [-20, -10, 20, 20];
    const games = nets.map((n, i) => g(String(i), `2026-04-0${i + 1}`, [["Cal", 30, 30 + n]]));
    const a = get(games, "comeback-kid")!;
    expect(a.player).toBe("Cal");
    expect(a.value).toBe(40);
    expect(a.stat).toBe("+£40.00 climb");
    expect(a.detail).toBe("from −£30.00 to +£10.00");
    // Never below zero, or never recovered: no award.
    expect(get([g("1", "2026-04-01", [["A", 20, 30]]), g("2", "2026-04-08", [["A", 20, 25]])], "comeback-kid")).toBeUndefined();
    expect(get([g("1", "2026-04-01", [["A", 20, 0]])], "comeback-kid")).toBeUndefined();
  });

  it("felt collector counts nights with nothing left", () => {
    const games = [
      g("1", "2026-01-01", [["A", 20, 0], ["B", 20, 0], ["C", 20, 40]]),
      g("2", "2026-01-08", [["A", 20, 5], ["B", 20, 0.005], ["C", 20, 40]]),
      g("3", "2026-01-15", [["A", 20, 10], ["B", 20, 20]]),
    ];
    const a = get(games, "felt-collector")!;
    expect(a.player).toBe("B");
    expect(a.stat).toBe("2 busts");
    expect(a.detail).toBe("out of 3 nights");
    expect(get([g("1", "2026-01-01", [["A", 20, 5]])], "felt-collector")).toBeUndefined();
  });

  it("presents awards in the fixed order", () => {
    const games = [
      g("1", "2026-10-01", [["A", 20, 60], ["B", 20, 0], ["C", 20, 20]]),
      g("2", "2026-10-08", [["A", 20, 30], ["B", 50, 0], ["C", 20, 20]]),
    ];
    const ids = run(games).awards.map((x) => x.id);
    expect(ids).toEqual(["biggest-winner", "season-champion", "luckiest-night", "iron-man", "most-rebuys", "felt-collector"]);
    for (const a of run(games).awards) expect(a.quip.length).toBeGreaterThan(0);
  });
});

describe("computeQuarterAwards", () => {
  const q4 = parseSeasonId("2026-Q4")!;
  const runQ = (games: HistoricalGame[], season = q4, now = NOW_DONE) => computeQuarterAwards(games, season, now);

  it("empty input gives no awards", () => {
    const night = runQ([]);
    expect(night.season).toEqual(q4);
    expect(night.gameCount).toBe(0);
    expect(night.awards).toEqual([]);
  });

  it("games outside the quarter's date range are excluded", () => {
    const games = [
      g("1", "2026-09-30", [["A", 20, 90]]), // Q3 — one day before Q4 starts.
      g("2", "2026-10-01", [["A", 20, 40], ["B", 20, 30]]), // Q4 — first day.
      g("3", "2026-12-31", [["A", 20, 50]]), // Q4 — last day.
      g("4", "2027-01-01", [["A", 20, 90]]), // Q1 2027 — one day after.
    ];
    const night = runQ(games);
    expect(night.gameCount).toBe(2);
  });

  it("hero award is always first and is the Quarter Champion, not the yearly Q4 Champion wording", () => {
    const games = [
      g("1", "2026-10-01", [["A", 20, 40], ["B", 20, 10]]),
      g("2", "2026-11-01", [["A", 20, 30], ["B", 20, 10]]),
    ];
    const night = runQ(games);
    expect(night.awards[0].id).toBe("quarter-champion");
    expect(night.awards[0].title).toBe("Quarter Champion");
    expect(night.awards[0].player).toBe("A");
    expect(night.awards[0].stat).toBe("+£30.00");
    expect(night.awards[0].detail).toBe("2 nights in Oct–Dec");
  });

  it("only includes Quarter Champion, Biggest Winner, Luckiest Night and Rebuy Royalty — never Most Improved, Iron Man, Comeback Kid or Felt Collector", () => {
    // A's buy-in rises (two rebuys) across enough nights that, if the
    // yearly categories leaked in here, Most Improved/Iron Man/Comeback
    // Kid/Felt Collector would all have a real candidate to pick.
    const games = [
      g("1", "2026-10-01", [["A", 25, 0], ["B", 25, 60]]),
      g("2", "2026-10-08", [["A", 25, 0], ["B", 25, 10]]),
      g("3", "2026-10-15", [["A", 50, 90], ["B", 25, 10]]),
      g("4", "2026-10-22", [["A", 25, 40], ["B", 25, 10]]),
    ];
    const ids = runQ(games).awards.map((a) => a.id);
    for (const id of ids) {
      expect(["quarter-champion", "biggest-winner", "luckiest-night", "most-rebuys"]).toContain(id);
    }
    expect(ids).not.toContain("most-improved");
    expect(ids).not.toContain("iron-man");
    expect(ids).not.toContain("comeback-kid");
    expect(ids).not.toContain("felt-collector");
  });

  it("Biggest Winner/Luckiest Night/Rebuy Royalty match the yearly night's scoring when scoped to the same games", () => {
    const games = [
      g("1", "2026-10-01", [["Jake", 25, 0], ["Tom", 25, 60], ["Sam", 60, 0]]),
      g("2", "2026-10-08", [["Jake", 25, 10], ["Tom", 25, 10], ["Sam", 25, 10]]),
    ];
    const yearly = computeAwards(games, 2026, NOW_DONE);
    const quarterly = runQ(games);
    for (const id of ["biggest-winner", "luckiest-night", "most-rebuys"] as const) {
      expect(quarterly.awards.find((a) => a.id === id)).toEqual(yearly.awards.find((a) => a.id === id));
    }
  });

  it("omits the hero award when nobody is eligible as champion (below MIN_NIGHTS_FOR_CHAMPION), but keeps the other categories", () => {
    const games = [g("1", "2026-10-01", [["A", 20, 60], ["B", 20, 10]])]; // one night only
    const night = runQ(games);
    expect(night.awards.find((a) => a.id === "quarter-champion")).toBeUndefined();
    expect(night.awards.find((a) => a.id === "biggest-winner")?.player).toBe("A");
  });

  it("works for a different quarter (Q2), not just Q4", () => {
    const q2 = parseSeasonId("2026-Q2")!;
    const games = [
      g("1", "2026-04-01", [["A", 20, 40], ["B", 20, 10]]),
      g("2", "2026-05-01", [["A", 20, 30], ["B", 20, 10]]),
    ];
    const night = runQ(games, q2, new Date("2026-07-05T12:00:00Z"));
    expect(night.season.id).toBe("2026-Q2");
    expect(night.awards[0].title).toBe("Quarter Champion");
    expect(night.awards[0].detail).toBe("2 nights in Apr–Jun");
  });
});
