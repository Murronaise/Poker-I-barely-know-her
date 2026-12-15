import { describe, expect, it } from "vitest";
import {
  aliasMapFromPairs,
  aliasMapFromRows,
  aliasMapToPairs,
  applyAliasesToGames,
  canonicalisePlayerName,
} from "./player-aliases";
import type { HistoricalGame } from "./historical-games";

const g = (id: string, players: [string, number, number, number?][]): HistoricalGame => ({
  id,
  date: "1 May 2026",
  playedAt: "2026-05-01",
  duration: "3h",
  blinds: "",
  totalPot: 0,
  location: "",
  players: players.map(([name, buyIn, cashOut, food = 0]) => ({ name, buyIn, cashOut, food })),
});

const aliases = aliasMapFromRows([{ alias_lower: "tobby", canonical_name: "Toby" }]);

describe("canonicalisePlayerName", () => {
  it("maps an alias to its canonical name, ignoring case and spaces", () => {
    expect(canonicalisePlayerName("Tobby", aliases)).toBe("Toby");
    expect(canonicalisePlayerName("  TOBBY ", aliases)).toBe("Toby");
  });

  it("leaves a name with no alias alone", () => {
    expect(canonicalisePlayerName("Kai", aliases)).toBe("Kai");
    expect(canonicalisePlayerName("Toby", aliases)).toBe("Toby");
  });

  it("follows a chain (A -> B -> C) to the end", () => {
    const chain = aliasMapFromRows([
      { alias_lower: "tobbi", canonical_name: "Tobby" },
      { alias_lower: "tobby", canonical_name: "Toby" },
    ]);
    expect(canonicalisePlayerName("Tobbi", chain)).toBe("Toby");
  });

  it("survives a loop (A -> B -> A) without hanging", () => {
    const loop = aliasMapFromRows([
      { alias_lower: "a", canonical_name: "B" },
      { alias_lower: "b", canonical_name: "A" },
    ]);
    expect(["A", "B"]).toContain(canonicalisePlayerName("A", loop));
  });

  it("round-trips through pairs (how the shared cache stores it)", () => {
    expect(canonicalisePlayerName("tobby", aliasMapFromPairs(aliasMapToPairs(aliases)))).toBe("Toby");
  });
});

describe("applyAliasesToGames", () => {
  it("renames a merged player so their nights count as one person's", () => {
    const games = [g("2", [["Tobby", 20, 30], ["Kai", 20, 10]]), g("1", [["Toby", 20, 25]])];
    const out = applyAliasesToGames(games, aliases);
    const names = out.flatMap((x) => x.players.map((p) => p.name));
    expect(names).toEqual(["Toby", "Kai", "Toby"]);
  });

  it("folds two merged names that played the same night into one row", () => {
    const out = applyAliasesToGames([g("1", [["Toby", 20, 30, 5], ["Tobby", 10, 5, 2]])], aliases);
    expect(out[0].players).toEqual([{ name: "Toby", buyIn: 30, cashOut: 35, food: 7 }]);
  });

  it("does not change the games it was given (money screens keep the originals)", () => {
    const games = [g("1", [["Tobby", 20, 30]])];
    const snapshot = JSON.stringify(games);
    applyAliasesToGames(games, aliases);
    expect(JSON.stringify(games)).toBe(snapshot);
  });

  it("returns the very same list when there are no merges", () => {
    const games = [g("1", [["Toby", 20, 30]])];
    expect(applyAliasesToGames(games, new Map())).toBe(games);
  });

  it("leaves untouched games as the same objects", () => {
    const untouched = g("1", [["Kai", 20, 30]]);
    const out = applyAliasesToGames([untouched, g("2", [["Tobby", 20, 30]])], aliases);
    expect(out[0]).toBe(untouched);
  });
});
