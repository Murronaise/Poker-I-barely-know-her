import { describe, expect, it } from "vitest";
import { headlineMoves, type CategoryPositionChanges, type PositionChange } from "./leaderboard-data";

const change = (player: string, before: number | null, after: number, played = true): PositionChange => ({
  player, before, after, delta: before === null ? 0 : before - after, value: "", played,
});
const board = (slug: string, ...changes: PositionChange[]): CategoryPositionChanges => ({
  slug, title: slug.toUpperCase(), metricLabel: "", changes,
});

describe("headlineMoves", () => {
  it("puts a new number one first, then the biggest jumps, one per player", () => {
    const moves = headlineMoves([
      board("a", change("Kai", 6, 2), change("Toby", 5, 4)),
      board("b", change("Kai", 2, 1), change("Jake", 7, 4)),
    ]);
    expect(moves.map((m) => [m.change.player, m.slug, m.change.after])).toEqual([
      ["Kai", "b", 1], ["Jake", "b", 4], ["Toby", "a", 4],
    ]);
  });

  it("leaves out drops, new entries and people who weren't there", () => {
    expect(headlineMoves([board("a", change("Kai", 1, 2), change("Ben", null, 5), change("Tony", 4, 3, false))])).toEqual([]);
  });

  it("stops at the limit", () => {
    const many = board("a", ...["A", "B", "C", "D", "E"].map((p, i) => change(p, i + 9, i + 2)));
    expect(headlineMoves([many])).toHaveLength(4);
  });
});
