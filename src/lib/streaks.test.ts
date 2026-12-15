import { describe, expect, it } from "vitest";
import { attendanceStreak } from "./streaks";
import type { HistoricalGame } from "./historical-games";

// One game on an ISO date with the given players (only the names matter here).
const game = (date: string, names: string[], id = date): HistoricalGame => ({
  id,
  date,
  playedAt: date,
  duration: "2h 00m",
  blinds: "£0.10 / £0.20",
  totalPot: 0,
  location: "Toby's House",
  players: names.map((name) => ({ name, buyIn: 20, cashOut: 20, food: 0 })),
});

// Five weekly nights, 5 Jan to 2 Feb 2026 (a 28-day span).
const WEEKLY = ["2026-01-05", "2026-01-12", "2026-01-19", "2026-01-26", "2026-02-02"];

describe("attendanceStreak", () => {
  it("returns null when there are no games", () => {
    expect(attendanceStreak([], "Toby")).toBeNull();
  });

  it("returns null when the player missed the most recent game night", () => {
    const games = [
      game("2026-01-05", ["Toby"]),
      game("2026-01-12", ["Toby"]),
      game("2026-01-19", ["Toby"]),
      game("2026-01-26", ["Toby"]),
      game("2026-02-02", ["Kai"]),
    ];
    expect(attendanceStreak(games, "Toby")).toBeNull();
  });

  it("stops the run at the most recent missed night", () => {
    const games = [
      game("2026-01-05", ["Kai"]), // missed
      game("2026-01-12", ["Toby"]),
      game("2026-01-19", ["Toby"]),
      game("2026-01-26", ["Toby"]),
      game("2026-02-02", ["Toby"]),
      game("2026-02-09", ["Toby"]),
    ];
    // Five nights in a row, 12 Jan to 9 Feb: exactly four weeks.
    expect(attendanceStreak(games, "Toby")).toEqual({ nights: 5, weeks: 4 });
  });

  it("is case-insensitive about the name", () => {
    const games = WEEKLY.map((d) => game(d, ["TOBY"]));
    expect(attendanceStreak(games, "toby")).toEqual({ nights: 5, weeks: 4 });
  });

  it("hides a run shorter than three nights", () => {
    const games = [
      game("2026-01-05", ["Kai"]),
      game("2026-01-12", ["Kai"]),
      game("2026-01-19", ["Toby"]),
      game("2026-01-26", ["Toby"]),
    ];
    expect(attendanceStreak(games, "Toby")).toBeNull();
  });

  it("hides a run that spans fewer than four whole weeks", () => {
    // Three nights in a row, but only 14 days from first to last.
    const games = [
      game("2026-01-12", ["Kai"]),
      game("2026-01-19", ["Toby"]),
      game("2026-01-26", ["Toby"]),
      game("2026-02-02", ["Toby"]),
    ];
    expect(attendanceStreak(games, "Toby")).toBeNull();
  });

  it("stops at a long unrecorded gap instead of counting across it", () => {
    const games = [
      // 2020 game, then a 5-year gap with no records, then recent nights.
      game("2020-12-31", ["Toby"]),
      game("2026-01-05", ["Toby"]),
      game("2026-01-12", ["Toby"]),
      game("2026-01-19", ["Toby"]),
      game("2026-02-02", ["Toby"]),
    ];
    expect(attendanceStreak(games, "Toby")).toEqual({ nights: 4, weeks: 4 });
  });

  it("does not count the nights before the player's first game as misses", () => {
    const games = [
      game("2026-01-05", ["Kai"]), // before Toby ever played
      game("2026-01-12", ["Toby", "Kai"]),
      game("2026-01-19", ["Toby"]),
      game("2026-01-26", ["Toby"]),
      game("2026-02-02", ["Toby"]),
      game("2026-02-09", ["Toby"]),
    ];
    expect(attendanceStreak(games, "Toby")).toEqual({ nights: 5, weeks: 4 });
  });

  it("counts a night as attended if the player sat in any game that night", () => {
    const games = [
      game("2026-01-05", ["Kai"], "a"),
      game("2026-01-05", ["Toby"], "b"),
      game("2026-01-12", ["Toby"]),
      game("2026-01-19", ["Toby"]),
      game("2026-01-26", ["Toby"]),
      game("2026-02-02", ["Toby"]),
    ];
    expect(attendanceStreak(games, "Toby")).toEqual({ nights: 5, weeks: 4 });
  });

  it("breaks the run on a night where the player sat in neither game", () => {
    const games = [
      game("2026-01-05", ["Kai"], "a"),
      game("2026-01-05", ["Kai"], "b"),
      game("2026-01-12", ["Toby"]),
      game("2026-01-19", ["Toby"]),
      game("2026-01-26", ["Toby"]),
      game("2026-02-02", ["Toby"]),
      game("2026-02-09", ["Toby"]),
    ];
    expect(attendanceStreak(games, "Toby")).toEqual({ nights: 5, weeks: 4 });
  });
});
