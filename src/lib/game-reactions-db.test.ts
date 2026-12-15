import { describe, expect, it } from "vitest";
import { REACTION_EMOJI, summariseReactions, type GameReaction } from "./game-reactions-db";

const r = (userId: string, emoji: string, createdAt: string, playerName = userId): GameReaction => ({
  userId,
  playerName,
  emoji,
  createdAt,
});

describe("summariseReactions", () => {
  it("returns every allowed emoji in order, with zero counts when nobody reacted", () => {
    const out = summariseReactions([], null);
    expect(out.map((s) => s.emoji)).toEqual([...REACTION_EMOJI]);
    expect(out.every((s) => s.count === 0 && !s.mine && s.names.length === 0)).toBe(true);
  });

  it("counts per emoji and lists reactors oldest first", () => {
    const out = summariseReactions(
      [r("b", "🔥", "2026-12-15T10:05:00Z", "Bea"), r("a", "🔥", "2026-12-15T10:01:00Z", "Al"), r("a", "😂", "2026-12-15T10:02:00Z", "Al")],
      null,
    );
    const fire = out.find((s) => s.emoji === "🔥")!;
    expect(fire.count).toBe(2);
    expect(fire.names).toEqual(["Al", "Bea"]);
    expect(out.find((s) => s.emoji === "😂")!.count).toBe(1);
  });

  it("marks only the emoji the viewer used as theirs", () => {
    const out = summariseReactions(
      [r("a", "🔥", "t1"), r("b", "👍", "t2"), r("a", "💰", "t3")],
      "a",
    );
    expect(out.filter((s) => s.mine).map((s) => s.emoji)).toEqual(["🔥", "💰"]);
  });

  it("is never 'mine' for a signed-out viewer, and ignores unknown emoji", () => {
    const out = summariseReactions([r("a", "🔥", "t1"), r("a", "🤡", "t2")], null);
    expect(out.some((s) => s.mine)).toBe(false);
    expect(out.reduce((n, s) => n + s.count, 0)).toBe(1);
  });
});
