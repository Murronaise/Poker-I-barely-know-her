// One player's ledger entry across every name merged into them. The ledger
// keeps names as written on the night (that is how settlements are recorded),
// so a profile has to add up the canonical name's entry and each alias's.

import type { LedgerEntry } from "./ledger";
import { canonicalisePlayerName, type AliasMap } from "./player-aliases";

export function aliasLedgerEntry(
  ledger: Map<string, LedgerEntry>,
  playerName: string,
  aliases: AliasMap,
): LedgerEntry | null {
  const wanted = canonicalisePlayerName(playerName, aliases).trim().toLowerCase();
  const matches = [...ledger.entries()].filter(
    ([key]) => canonicalisePlayerName(key, aliases).trim().toLowerCase() === wanted,
  );
  if (matches.length === 0) return null;

  // A night where two of the names both played is one row.
  const byGame = new Map<string, LedgerEntry["unsettled"][number]>();
  for (const [, entry] of matches) {
    for (const s of entry.unsettled) {
      const seen = byGame.get(s.gameId);
      byGame.set(s.gameId, seen ? { ...seen, pence: seen.pence + s.pence } : s);
    }
  }
  const unsettled = [...byGame.values()].sort(
    (a, b) => new Date(a.date).getTime() - new Date(b.date).getTime(),
  );

  return {
    displayName: playerName,
    outstandingPence: matches.reduce((sum, [, e]) => sum + e.outstandingPence, 0),
    unsettled,
  };
}
