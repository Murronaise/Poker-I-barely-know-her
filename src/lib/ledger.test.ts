import { describe, expect, it } from "vitest";
import { computeLedger, ledgerEntryFor, formatLedgerPence, settlementsByGame, type SettlementsByGame } from "./ledger";
import type { HistoricalGame, HistoricalPlayer } from "./historical-games";
import { THE_USUAL } from "./groups/settings";

const ADMIN_PLAYER = THE_USUAL.banker;
const FOOD_PAYER = THE_USUAL.foodPayer;

// computeLedger is the pure part of this module; loadAllSettlements / loadLedger
// do Supabase I/O and are not tested here.

const game = (id: string, date: string, players: HistoricalPlayer[]): HistoricalGame => ({
  id,
  date,
  duration: "3h 00m",
  blinds: "£0.10 / £0.20",
  totalPot: players.reduce((s, p) => s + p.buyIn, 0),
  location: "Test",
  players,
});
const P = (name: string, buyIn: number, cashOut: number, food = 0): HistoricalPlayer => ({ name, buyIn, cashOut, food });
const none: SettlementsByGame = new Map();
const total = (m: ReturnType<typeof computeLedger>) =>
  [...m.values()].reduce((s, e) => s + e.outstandingPence, 0);

describe("computeLedger", () => {
  it("ignores the admin and gives each other player a signed row", () => {
    const g = game("g1", "1 May 2026", [
      P(ADMIN_PLAYER, 25, 60),
      P("Ann", 25, 40),
      P("Bob", 25, 10),
      P("Cat", 25, 0),
    ]);
    const l = computeLedger([g], none);
    expect(l.has(ADMIN_PLAYER.toLowerCase())).toBe(false);
    expect(l.get("ann")?.outstandingPence).toBe(1500);
    expect(l.get("bob")?.outstandingPence).toBe(-1500);
    expect(l.get("cat")?.outstandingPence).toBe(-2500);
  });

  it("nobody owes more than they lost (poker only)", () => {
    const g = game("g1", "1 May 2026", [P(ADMIN_PLAYER, 25, 80), P("Ann", 50, 5), P("Bob", 25, 15), P("Cat", 25, 0)]);
    for (const e of computeLedger([g], none).values()) {
      if (e.outstandingPence < 0) expect(-e.outstandingPence).toBeLessThanOrEqual(5000);
    }
    expect(computeLedger([g], none).get("ann")?.outstandingPence).toBe(-4500);
  });

  it("rows plus admin's own net sum to zero when there is no food", () => {
    const players = [P(ADMIN_PLAYER, 25, 37.35), P("Ann", 25, 61.15), P("Bob", 25, 0.5), P("Cat", 50, 26)];
    const l = computeLedger([game("g", "1 May 2026", players)], none);
    const adminNet = Math.round((37.35 - 25) * 100);
    expect(total(l) + adminNet).toBe(0);
  });

  it("folds food in, except for the food payer", () => {
    const g = game("g1", "1 May 2026", [
      P("Ann", 25, 25, 10),
      P(FOOD_PAYER, 25, 25, 10),
    ]);
    const l = computeLedger([g], none);
    expect(l.get("ann")?.outstandingPence).toBe(-1000);
    // Food payer is admin by default, so excluded. Check the payer isn't charged when not admin-excluded:
    expect(l.has(FOOD_PAYER.toLowerCase())).toBe(ADMIN_PLAYER.toLowerCase() !== FOOD_PAYER.toLowerCase());
  });

  it("matches name case-insensitively and keeps the latest capitalisation", () => {
    const old = game("g1", "1 Apr 2026", [P("ann", 25, 35)]);
    const recent = game("g2", "1 May 2026", [P("Ann", 25, 20)]);
    const l = computeLedger([recent, old], none); // most-recent-first
    const e = ledgerEntryFor(l, "ANN");
    expect(e?.displayName).toBe("Ann");
    expect(e?.outstandingPence).toBe(500);
    expect(e?.unsettled.map((u) => u.gameId)).toEqual(["g1", "g2"]); // oldest first
  });

  it("skips settled players per game and zero-sum nights", () => {
    const g1 = game("g1", "1 Apr 2026", [P("Ann", 25, 35), P("Bob", 25, 25)]);
    const g2 = game("g2", "1 May 2026", [P("Ann", 25, 30)]);
    const settled: SettlementsByGame = settlementsByGame([["g1", "ann", 1000]]);
    const l = computeLedger([g2, g1], settled);
    expect(l.get("ann")?.outstandingPence).toBe(500);
    expect(l.get("ann")?.unsettled).toHaveLength(1);
    expect(l.has("bob")).toBe(false);
    expect(ledgerEntryFor(l, "nobody")).toBeNull();
  });

  it("rounding to pence is per-game exact: float sums never leak a penny", () => {
    // 0.1 + 0.2 style inputs.
    const g = game("g", "1 May 2026", [P("Ann", 10.1, 20.3), P("Bob", 20.3, 10.1)]);
    const l = computeLedger([g], none);
    expect(l.get("ann")?.outstandingPence).toBe(1020);
    expect(l.get("bob")?.outstandingPence).toBe(-1020);
    expect(total(l)).toBe(0);
    for (const e of l.values()) expect(Number.isInteger(e.outstandingPence)).toBe(true);
  });

  it("outstanding equals the sum of unsettled entries", () => {
    const gs = [
      game("g3", "3 May 2026", [P("Ann", 25, 10.01, 3.33)]),
      game("g2", "2 May 2026", [P("Ann", 25, 49.99)]),
      game("g1", "1 May 2026", [P("Ann", 25, 25.004)]),
    ];
    const e = computeLedger(gs, none).get("ann")!;
    expect(e.outstandingPence).toBe(e.unsettled.reduce((s, u) => s + u.pence, 0));
  });
});

describe("formatLedgerPence", () => {
  it("is signed", () => {
    expect(formatLedgerPence(1500)).toBe("+£15.00");
    expect(formatLedgerPence(-1500)).toBe("\u2212£15.00");
  });
});

describe("computeLedger after a paid game is edited", () => {
  // Ann is £15 up, Bob £15 down, Cat level.
  const g = game("g1", "1 May 2026", [P("Ann", 25, 40), P("Bob", 25, 10), P("Cat", 25, 25)]);
  const open = (rows: [string, string, number | null][]) =>
    Object.fromEntries([...computeLedger([g], settlementsByGame(rows))].map(([k, e]) => [k, e.outstandingPence]));

  it("counts a tick that still matches, or never recorded an amount, as fully paid", () => {
    expect(open([["g1", "ann", 1500], ["g1", "bob", -1500]])).toEqual({});
    expect(open([["g1", "ann", null], ["g1", "bob", null]])).toEqual({});
  });

  it("leaves only the difference open, in whichever direction it falls", () => {
    // Ann was paid £10 of £15; Bob paid £20 of £15.
    expect(open([["g1", "ann", 1000], ["g1", "bob", -2000]])).toEqual({ ann: 500, bob: 500 });
    // Ann was ticked as having lost £5; Cat paid £3 but came out level.
    expect(open([["g1", "ann", -500], ["g1", "bob", -1500], ["g1", "cat", -300]])).toEqual({ ann: 2000, cat: 300 });
  });

  it("ignores ticks belonging to another game", () => {
    expect(open([["g2", "ann", 1500], ["g2", "bob", -1500]])).toEqual({ ann: 1500, bob: -1500 });
  });
});
