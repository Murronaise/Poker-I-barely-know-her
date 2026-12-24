import { afterEach, describe, expect, it, vi } from "vitest";
import { settingsAre, THE_USUAL } from "./groups/settings";
import type { HistoricalGame } from "./historical-games";
import { computeLedger, ledgersByBanker, moneyTotals, settlementsByGame } from "./ledger";
import { foodOff, nightPence } from "./night-money";
import { computeGameSettlementAmountPence } from "./settlement-amount";

const holds = (banker: string, foodPayer = banker) => {
  vi.stubGlobal("window", { location: { pathname: "/" } });
  settingsAre("this page", { ...THE_USUAL, banker, foodPayer });
};
afterEach(() => { holds("Toby"); vi.unstubAllGlobals(); });

const night = (id: string, players: [string, number, number, number][], more: Partial<HistoricalGame> = {}): HistoricalGame => ({
  id, date: "1 May 2026", duration: "4h 00m", blinds: "", totalPot: 0, location: "",
  players: players.map(([name, buyIn, cashOut, food]) => ({ name, buyIn, cashOut, food })), ...more,
});
const none = settlementsByGame([]);
const A = night("a", [["Toby", 10, 5, 4], ["Kai", 10, 25, 4], ["Harry", 10, 0, 4]]);

describe("one night", () => {
  it("is with whoever holds the money, food included", () => {
    holds("Toby");
    expect([nightPence(A, "Toby"), nightPence(A, "kai"), nightPence(A, "Harry"), nightPence(A, "Wren")]).toEqual([null, 1100, -1400, null]);
  });

  it("somebody else who paid for the food gets everyone's share back, guests' and the banker's too", () => {
    holds("Toby", "Kai");
    expect(nightPence(A, "Kai")).toBe(1500 + 800);
    expect(nightPence(A, "Harry")).toBe(-1400);
    const g = night("g", [["Toby", 10, 5, 4], ["Kai", 10, 15, 4]], { guests: [{ name: "Sam", buyIn: 0, cashOut: 0, food: 3, guest: true }] });
    expect(nightPence(g, "Kai")).toBe(500 + 700);
  });

  it("the money always adds up: what the banker's left with is their own night", () => {
    for (const [banker, payer] of [["Toby", "Toby"], ["Toby", "Kai"], ["Kai", "Harry"], ["Harry", "Toby"], ["Toby", "Wren"]]) {
      holds(banker, payer);
      const others = A.players.reduce((sum, p) => sum + (nightPence(A, p.name) ?? 0), 0);
      const own = A.players.find((p) => p.name === banker)!;
      const paidByBanker = payer === banker || payer === "Wren";
      expect(-others, `${banker}, ${payer}`).toBe((own.cashOut - own.buyIn) * 100 + (paidByBanker ? 800 : -400));
    }
  });

  it("if they weren't there, the food goes to whoever holds the money", () => {
    holds("Toby", "Wren");
    expect(foodOff(A, A.players[2])).toBe(400);
  });

  it("a tick covers what the ledger says, whoever they are", () => {
    holds("Toby", "Kai");
    for (const p of A.players) expect(computeGameSettlementAmountPence(A, p.name) ?? 0).toBe(computeLedger([A], none).get(p.name.toLowerCase())?.outstandingPence ?? 0);
  });
});

describe("after somebody else takes over the money", () => {
  const old = { ...A, banker: "Toby", foodPayer: "Toby" };
  const after = night("b", [["Toby", 10, 30, 0], ["Kai", 10, 0, 0], ["Harry", 10, 0, 0]]);

  it("old debts stay with who they were with, and nobody's are added together", () => {
    holds("Kai");
    const both = ledgersByBanker([after, old], none);
    expect(both.map((b) => [b.banker, Object.fromEntries([...b.ledger].map(([k, e]) => [k, e.outstandingPence]))])).toEqual([
      ["Kai", { toby: 2000, harry: -1000 }],
      ["Toby", { kai: 1100, harry: -1400 }],
    ]);
    expect(moneyTotals(both)).toEqual({ inPence: 2400, outPence: 3100, inCount: 1, outCount: 2, people: 3 });
  });

  it("a night with a name on it doesn't care who's picked", () => {
    const seen = ["Toby", "Kai", "Harry"].map((b) => (holds(b), old.players.map((p) => nightPence(old, p.name))));
    expect(new Set(seen.map((x) => JSON.stringify(x))).size).toBe(1);
  });

  it("there's just the one list until then", () => {
    holds("Toby");
    expect(ledgersByBanker([A], none)).toHaveLength(1);
    expect(ledgersByBanker([], none)).toMatchObject([{ banker: "Toby" }]);
  });
});
