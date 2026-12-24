import { describe, expect, it } from "vitest";
import { planPayoutNetting, type NettingDebt } from "./payout-netting";
import { computeLedger, settlementsByGame } from "./ledger";
import type { HistoricalGame, HistoricalPlayer } from "./historical-games";
import { THE_USUAL } from "./groups/settings";

const ADMIN_PLAYER = THE_USUAL.banker;

const debt = (gameId: string, owedPence: number): NettingDebt => ({ gameId, date: gameId, owedPence });

describe("planPayoutNetting", () => {
  it("cancels a smaller debt and leaves the difference to pay", () => {
    const p = planPayoutNetting(3000, [debt("g1", 2000)]);
    expect(p.offsets.map((d) => d.gameId)).toEqual(["g1"]);
    expect(p.offsetPence).toBe(2000);
    expect(p.netPence).toBe(1000);
    expect(p.grossPence).toBe(3000);
  });

  it("an exact match nets to zero (nothing to pay)", () => {
    const p = planPayoutNetting(2000, [debt("g1", 2000)]);
    expect(p.netPence).toBe(0);
    expect(p.offsets).toHaveLength(1);
  });

  it("never cancels part of a game: a debt bigger than the winnings is skipped", () => {
    const p = planPayoutNetting(1000, [debt("g1", 2000)]);
    expect(p.offsets).toEqual([]);
    expect(p.skipped.map((d) => d.gameId)).toEqual(["g1"]);
    expect(p.netPence).toBe(1000);
  });

  it("goes oldest first, skips what doesn't fit, but still uses later smaller debts", () => {
    // Winnings £30. Oldest debts first: £25 fits, £20 would overshoot (skipped), £5 fits.
    const p = planPayoutNetting(3000, [debt("old", 2500), debt("mid", 2000), debt("new", 500)]);
    expect(p.offsets.map((d) => d.gameId)).toEqual(["old", "new"]);
    expect(p.skipped.map((d) => d.gameId)).toEqual(["mid"]);
    expect(p.offsetPence).toBe(3000);
    expect(p.netPence).toBe(0);
  });

  it("every debt is either offset or skipped, never both, never lost", () => {
    const debts = [debt("a", 700), debt("b", 1900), debt("c", 400), debt("d", 1200)];
    const p = planPayoutNetting(2500, debts);
    const ids = [...p.offsets, ...p.skipped].map((d) => d.gameId).sort();
    expect(ids).toEqual(["a", "b", "c", "d"]);
    expect(p.offsetPence + p.netPence).toBe(p.grossPence);
    expect(p.netPence).toBeGreaterThanOrEqual(0);
  });

  it("ignores no-op debts and handles no winnings", () => {
    expect(planPayoutNetting(0, [debt("g1", 500)]).offsets).toEqual([]);
    expect(planPayoutNetting(1000, [debt("g1", 0)]).offsets).toEqual([]);
    expect(planPayoutNetting(1000, []).netPence).toBe(1000);
  });
});

// The end-to-end money check, using the real ledger: after netting and ticking
// every game involved, the ledger has nothing left for that player, and what the
// host pays equals what the ledger said was outstanding overall.
describe("netting against the real ledger", () => {
  const P = (name: string, buyIn: number, cashOut: number, food = 0): HistoricalPlayer => ({
    name, buyIn, cashOut, food,
  });
  const game = (id: string, players: HistoricalPlayer[]): HistoricalGame => ({
    id, date: id, duration: "3h", blinds: "x", totalPot: 0, location: "T", players,
  });
  // games are most-recent-first, like the app
  const games = [
    game("dec", [P(ADMIN_PLAYER, 25, 25), P("Ann", 25, 55)]), // Ann +£30
    game("nov", [P(ADMIN_PLAYER, 25, 45), P("Ann", 25, 5)], ), // Ann -£20
  ];

  it("host pays the ledger's overall balance, and ticking both games leaves nothing open", () => {
    const ledger = computeLedger(games, new Map());
    const ann = ledger.get("ann")!;
    const wins = ann.unsettled.filter((u) => u.pence > 0);
    const debts = ann.unsettled
      .filter((u) => u.pence < 0)
      .map((u) => ({ gameId: u.gameId, date: u.date, owedPence: -u.pence }));
    const plan = planPayoutNetting(wins.reduce((n, w) => n + w.pence, 0), debts);

    expect(plan.netPence).toBe(ann.outstandingPence); // 3000 - 2000 = 1000
    expect(plan.netPence).toBe(1000);

    const settled = settlementsByGame(
      [...wins.map((w) => [w.gameId, w.pence] as const), ...plan.offsets.map((o) => [o.gameId, -o.owedPence] as const)].map(
        ([id, pence]) => [id, "ann", pence] as const,
      ),
    );
    expect(computeLedger(games, settled).get("ann")).toBeUndefined();
  });
});
