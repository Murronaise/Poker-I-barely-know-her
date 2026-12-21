import { describe, expect, it } from "vitest";
import { aliasLedgerEntry } from "./alias-ledger-entry";
import type { LedgerEntry } from "./ledger";

const entry = (displayName: string, gameId: string, date: string, pence: number): LedgerEntry => ({
  displayName,
  outstandingPence: pence,
  unsettled: [{ gameId, date, pence }],
});

describe("aliasLedgerEntry", () => {
  const aliases = new Map([["tobby", "Toby"]]);

  it("adds up debts under the canonical name and its aliases, oldest first", () => {
    const ledger = new Map([
      ["toby", entry("Toby", "2", "2026-02-01", -500)],
      ["tobby", entry("Tobby", "1", "2026-01-01", -250)],
      ["ann", entry("Ann", "1", "2026-01-01", 750)],
    ]);
    const result = aliasLedgerEntry(ledger, "Toby", aliases)!;
    expect(result.outstandingPence).toBe(-750);
    expect(result.unsettled.map((s) => s.gameId)).toEqual(["1", "2"]);
  });

  it("finds a debt held only under an alias", () => {
    const ledger = new Map([["tobby", entry("Tobby", "1", "2026-01-01", -250)]]);
    expect(aliasLedgerEntry(ledger, "Toby", aliases)?.outstandingPence).toBe(-250);
  });

  it("returns null when nothing matches", () => {
    expect(aliasLedgerEntry(new Map(), "Toby", aliases)).toBeNull();
  });
});
