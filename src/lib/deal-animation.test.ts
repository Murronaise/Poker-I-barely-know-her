import { describe, expect, it } from "vitest";
import {
  CARDS_PER_PLAYER,
  cardDelay,
  dealDurationMs,
  dealStep,
  shouldDeal,
} from "./deal-animation";

describe("deal-animation", () => {
  it("deals only a fresh game this device hasn't dealt before", () => {
    expect(shouldDeal({ restored: false, gameId: "g1", dealt: [], playerCount: 6 })).toBe(true);
    expect(shouldDeal({ restored: true, gameId: "g1", dealt: [], playerCount: 6 })).toBe(false);
    expect(shouldDeal({ restored: false, gameId: "g1", dealt: ["g1"], playerCount: 6 })).toBe(false);
    expect(shouldDeal({ restored: false, gameId: "g2", dealt: ["g1"], playerCount: 6 })).toBe(true);
    expect(shouldDeal({ restored: false, gameId: "g1", dealt: [], playerCount: 0 })).toBe(false);
  });

  it("deals round the table: everyone gets a card before anyone gets a second", () => {
    const n = 5;
    expect(cardDelay(0, 0, n)).toBeLessThan(cardDelay(n - 1, 0, n));
    expect(cardDelay(n - 1, 0, n)).toBeLessThan(cardDelay(0, 1, n));
  });

  it("keeps the whole flourish short however big the table is", () => {
    for (const n of [1, 2, 6, 9, 12, 20]) {
      expect(dealDurationMs(n)).toBeLessThan(3500);
    }
    // Bigger tables deal faster per card, never slower.
    expect(dealStep(12)).toBeLessThanOrEqual(dealStep(4));
    expect(CARDS_PER_PLAYER).toBe(4);
  });
});
