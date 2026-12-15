import { describe, expect, it } from "vitest";
import { cleanSideBetText, sortSideBets, SIDE_BET_MAX, type SideBet } from "./side-bets-db";

const bet = (id: string, createdAt: string, resolvedAt: string | null = null): SideBet => ({
  id,
  gameId: "g1",
  description: id,
  proposedByName: "Kai",
  createdAt,
  winnerName: null,
  resolvedAt,
});

describe("cleanSideBetText", () => {
  it("trims and collapses whitespace", () => {
    expect(cleanSideBetText("  first   to bust\n buys pizza ")).toEqual({
      ok: true,
      text: "first to bust buys pizza",
    });
  });
  it("rejects text that is too short or too long", () => {
    expect(cleanSideBetText("  a ").ok).toBe(false);
    expect(cleanSideBetText("x".repeat(SIDE_BET_MAX + 1)).ok).toBe(false);
    expect(cleanSideBetText("x".repeat(SIDE_BET_MAX)).ok).toBe(true);
  });
});

describe("sortSideBets", () => {
  it("puts open bets first (oldest first), then resolved ones", () => {
    const sorted = sortSideBets([
      bet("done", "2026-12-15T10:00:00Z", "2026-12-15T23:00:00Z"),
      bet("late", "2026-12-15T12:00:00Z"),
      bet("early", "2026-12-15T09:00:00Z"),
    ]);
    expect(sorted.map((b) => b.id)).toEqual(["early", "late", "done"]);
  });
});
