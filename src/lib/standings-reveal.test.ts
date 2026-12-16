import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  loadRevealed,
  markRevealed,
  revealSchedule,
  shouldReveal,
} from "./standings-reveal";

describe("play once per game", () => {
  const store = new Map<string, string>();
  beforeEach(() => {
    store.clear();
    vi.stubGlobal("localStorage", {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => void store.set(k, v),
    });
  });
  afterEach(() => vi.unstubAllGlobals());

  it("reveals a new game, then never again", () => {
    expect(shouldReveal({ gameId: "g1", playerCount: 6 })).toBe(true);
    markRevealed("g1");
    expect(shouldReveal({ gameId: "g1", playerCount: 6 })).toBe(false);
    expect(shouldReveal({ gameId: "g2", playerCount: 6 })).toBe(true);
  });

  it("keeps only the latest 100 games", () => {
    for (let i = 0; i < 105; i++) markRevealed(`g${i}`);
    expect(loadRevealed()).toHaveLength(100);
    expect(loadRevealed()).not.toContain("g0");
    expect(loadRevealed()).toContain("g104");
  });
});

describe("revealSchedule", () => {
  it("climbs from last place and lands the winner last", () => {
    const { delays, winners, winnerAt } = revealSchedule([30, 10, -5, -15, -20]);
    expect(winners).toBe(1);
    expect(delays[0]).toBe(winnerAt);
    for (let i = 1; i < delays.length; i++) expect(delays[i]).toBeLessThan(delays[i - 1]);
  });

  it("lands joint top winners together", () => {
    const { delays, winners } = revealSchedule([10, 10, -5, -15]);
    expect(winners).toBe(2);
    expect(delays[0]).toBe(delays[1]);
    expect(delays[1]).toBeGreaterThan(delays[2]);
  });

  it("has no winner moment when nobody is up", () => {
    const { winners, winnerAt } = revealSchedule([0, 0, 0]);
    expect(winners).toBe(0);
    expect(winnerAt).toBeNull();
  });

  it("shows every number within 4 seconds, even at a full table", () => {
    for (let n = 2; n <= 12; n++) {
      const nets = Array.from({ length: n }, (_, i) => (i === 0 ? n - 1 : -1));
      const { winnerAt, totalS } = revealSchedule(nets);
      expect(winnerAt).toBeLessThanOrEqual(4);
      expect(totalS).toBeLessThanOrEqual(5);
    }
  });
});
