import { describe, it, expect } from "vitest";
import { computeGameSettlementAmountPence, computeTickStaleness, stillOpenPence } from "./settlement-amount";
import { THE_USUAL } from "./groups/settings";
import type { HistoricalGame } from "./historical-games";

const ADMIN_PLAYER = THE_USUAL.banker;
const FOOD_PAYER = THE_USUAL.foodPayer;

function game(players: { name: string; buyIn: number; cashOut: number; food: number }[]): Pick<HistoricalGame, "players"> {
  return { players };
}

describe("computeGameSettlementAmountPence", () => {
  it("returns negative pence for a losing player (they owe the admin)", () => {
    const g = game([
      { name: "Alice", buyIn: 50, cashOut: 20, food: 0 },
      { name: ADMIN_PLAYER, buyIn: 50, cashOut: 80, food: 0 },
    ]);
    expect(computeGameSettlementAmountPence(g, "Alice")).toBe(-3000);
  });

  it("returns positive pence for a winning player (admin owes them)", () => {
    const g = game([
      { name: "Alice", buyIn: 50, cashOut: 80, food: 0 },
      { name: ADMIN_PLAYER, buyIn: 50, cashOut: 20, food: 0 },
    ]);
    expect(computeGameSettlementAmountPence(g, "Alice")).toBe(3000);
  });

  it("folds in food owed to the food payer, reducing what a winner nets", () => {
    const g = game([
      { name: "Alice", buyIn: 50, cashOut: 80, food: 10 },
      { name: FOOD_PAYER, buyIn: 50, cashOut: 20, food: 0 },
    ]);
    // pokerNet = 30, food owed = 10 (Alice isn't the food payer) -> 20 net
    expect(computeGameSettlementAmountPence(g, "Alice")).toBe(2000);
  });

  // FOOD_PAYER and ADMIN_PLAYER are both "Toby" today (local-store.ts notes
  // they're configurable separately for the day they diverge), so the food
  // payer is always also the admin and hits the admin-exclusion branch
  // first — there's no way to exercise "food payer who isn't the admin"
  // against the real constants right now. The "isFoodPayer -> foodOwed 0"
  // branch itself is still real code, exercised indirectly by every other
  // non-food-payer test above (their food share is NOT zeroed).
  it("excludes the admin even when they're also the food payer", () => {
    const g = game([
      { name: FOOD_PAYER, buyIn: 50, cashOut: 20, food: 15 },
      { name: "Bob", buyIn: 50, cashOut: 80, food: 0 },
    ]);
    expect(FOOD_PAYER.toLowerCase()).toBe(ADMIN_PLAYER.toLowerCase());
    expect(computeGameSettlementAmountPence(g, FOOD_PAYER)).toBeNull();
  });

  it("returns null for the admin (excluded from the ledger)", () => {
    const g = game([{ name: ADMIN_PLAYER, buyIn: 50, cashOut: 20, food: 0 }]);
    expect(computeGameSettlementAmountPence(g, ADMIN_PLAYER)).toBeNull();
  });

  it("returns null for a player not on the roster", () => {
    const g = game([{ name: "Alice", buyIn: 50, cashOut: 20, food: 0 }]);
    expect(computeGameSettlementAmountPence(g, "Zara")).toBeNull();
  });

  it("returns null for a zero-sum player (nothing to settle)", () => {
    const g = game([{ name: "Alice", buyIn: 50, cashOut: 50, food: 0 }]);
    expect(computeGameSettlementAmountPence(g, "Alice")).toBeNull();
  });

  it("is case-insensitive on player name", () => {
    const g = game([{ name: "Alice", buyIn: 50, cashOut: 20, food: 0 }]);
    expect(computeGameSettlementAmountPence(g, "ALICE")).toBe(-3000);
  });
});

describe("computeTickStaleness", () => {
  it("is never stale when not settled", () => {
    expect(computeTickStaleness(false, -3000, -5000)).toEqual({ stale: false });
  });

  it("is not stale when either amount is unknown (a tick from before amounts were stored)", () => {
    expect(computeTickStaleness(true, null, -5000)).toEqual({ stale: false });
    expect(computeTickStaleness(true, -3000, null)).toEqual({ stale: false });
  });

  it("is not stale when the amounts match exactly", () => {
    expect(computeTickStaleness(true, -3000, -3000)).toEqual({ stale: false });
  });

  it("says who owes whom, and how much, after an edit", () => {
    const cases: [stored: number, live: number, open: number][] = [
      [-3000, -5000, -2000], // loser now owes more
      [3000, 5000, 2000], // winner is owed more
      [-5000, -3000, 2000], // loser overpaid
      [5000, 3000, -2000], // winner was overpaid
      [3000, -1000, -4000], // paid out, but actually lost
      [-3000, 0, 3000], // paid, but actually came out level
    ];
    for (const [stored, live, open] of cases) {
      expect(computeTickStaleness(true, stored, live)).toEqual({
        stale: true,
        paidPence: Math.abs(stored),
        openPence: open,
      });
    }
  });
});

describe("stillOpenPence", () => {
  it("is the whole line with no tick, and nothing once it's ticked", () => {
    expect(stillOpenPence(null, -4500)).toBe(-4500);
    expect(stillOpenPence({ settledAmountPence: -4500 }, -4500)).toBe(0);
    // Ticked before amounts were kept.
    expect(stillOpenPence({ settledAmountPence: null }, 3000)).toBe(0);
  });
  it("is what an edit since left open, whichever way it goes", () => {
    expect(stillOpenPence({ settledAmountPence: -4000 }, -4500)).toBe(-500);
    expect(stillOpenPence({ settledAmountPence: -4500 }, -4000)).toBe(500);
    expect(stillOpenPence({ settledAmountPence: 3000 }, 2000)).toBe(-1000);
  });
});
