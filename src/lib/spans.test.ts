import { describe, expect, it } from "vitest";
import type { HistoricalGame } from "./historical-games";
import { gamesIn, spansOf } from "./spans";

const on = (date: string) => ({ id: date, date, players: [] }) as unknown as HistoricalGame;
const now = new Date("2026-05-31T12:00:00Z");
const games = [on("2 May 2026"), on("28 Feb 2026"), on("27 Feb 2026"), on("31 Dec 2020")];

describe("which nights", () => {
  it("offers the years there are, and three months", () => {
    expect(spansOf(games, now).map((s) => s.key)).toEqual(["all", "2026", "2020", "3m"]);
  });

  it("offers nothing when it would all be the same", () => {
    expect(spansOf([on("2 May 2026"), on("1 May 2026")], now)).toEqual([]);
    expect(spansOf([], now)).toEqual([]);
  });

  it("keeps to the span", () => {
    expect(gamesIn(games, "2026", now)).toHaveLength(3);
    expect(gamesIn(games, "3m", now).map((g) => g.date)).toEqual(["2 May 2026", "28 Feb 2026"]);
    expect(gamesIn(games, "all", now)).toBe(games);
  });
});
