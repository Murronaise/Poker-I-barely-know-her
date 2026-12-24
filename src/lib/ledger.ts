// Running balance ledger across every historical session. Combines the
// session log (historicalGames) with the per-game `game_settlements` table
// to compute, per player, the total outstanding amount (signed) and a
// breakdown of which sessions still need settling.
//
// Sign convention (player-centric):
//   * negative  → player owes admin
//   * positive  → admin owes player (a winner who hasn't been paid)
//   * zero      → all square
//
// Food is folded into the combined number, matching the way the per-game
// settlement screen displays it. Players who happen to be the food payer
// don't pay themselves a food share. The admin themselves is excluded
// from the ledger entirely — they're the hub, not a participant in the
// outstanding pool.

import { bankerHere } from "@/lib/groups/settings";
import { bankerOf, nightPence } from "./night-money";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { HistoricalGame } from "./historical-games";
import { formatMoneyPence } from "./money";
import { readAll } from "./read-all";


export type LedgerSessionEntry = {
  gameId: string;
  date: string;
  /** Signed amount in pence — negative ⇒ player owes admin. */
  pence: number;
};

export type LedgerEntry = {
  /** Original-case name from the most recent session. */
  displayName: string;
  /** Sum of `pence` across every unsettled session. */
  outstandingPence: number;
  /** Sessions where this player still has an open balance. */
  unsettled: LedgerSessionEntry[];
};

/**
 * Lower-cased player key → the signed pence their paid tick covered (same sign
 * as LedgerSessionEntry), or null when the amount wasn't recorded.
 */
export type SettledAmounts = ReadonlyMap<string, number | null>;

/** Map of game_id → the players marked paid for that game. */
export type SettlementsByGame = Map<string, SettledAmounts>;

/** Build that map from [game_id, player_key, settled pence] rows. */
export function settlementsByGame(
  rows: Iterable<readonly [string, string, number | null]>,
): SettlementsByGame {
  const out = new Map<string, Map<string, number | null>>();
  for (const [gameId, key, pence] of rows) {
    let game = out.get(gameId);
    if (!game) out.set(gameId, (game = new Map()));
    game.set(key, pence);
  }
  return out;
}

/**
 * Bulk-fetch every settled (game_id, player_key) record. Used by the
 * ledger page-loader — one query instead of one per game. Fails safe to
 * an empty map if the table doesn't exist yet.
 */
export async function loadAllSettlements(
  client: SupabaseClient,
  options?: { throwOnError?: boolean },
): Promise<SettlementsByGame> {
  const strict = options?.throwOnError === true;
  try {
    const { data, error } = await readAll<{ game_id: string; player_key: string; settled_amount_pence: number | null }>((from, to) =>
        client.from("game_settlements").select("game_id, player_key, settled_amount_pence").order("game_id").order("player_key").range(from, to),
    );
    if (error) {
      if (strict) throw new Error(`settlements read: ${error.message}`);
      return new Map();
    }
    return settlementsByGame(
      (data ?? []).map(
        (r) => [r.game_id, r.player_key, r.settled_amount_pence] as const,
      ),
    );
  } catch (err) {
    if (strict) throw err;
    // Migration may not be applied — empty map is the safe failure mode for
    // display-only callers; server jobs pass `throwOnError`.
  }
  return new Map();
}

/**
 * What's still open between the host and one player for one game. A tick
 * settles exactly the amount it recorded, so if the game was edited afterwards
 * only the difference is open (and it can point the other way: a loser who
 * paid too much is owed the extra). A tick with no recorded amount settles the
 * game outright, as it always has.
 */
export function openPence(
  livePence: number,
  settled: SettledAmounts | undefined,
  key: string,
): number {
  if (!settled?.has(key)) return livePence;
  const covered = settled.get(key);
  return covered == null ? 0 : livePence - covered;
}

/**
 * Walk the session log + settlement records and produce one ledger entry
 * per non-admin player. Pure compute — easy to unit-test, no I/O.
 *
 * It adds up every night it's given, whoever held the money. To say who owes
 * whom, use ledgersByBanker(): debts to two people can't be added together.
 */
export function computeLedger(
  games: readonly HistoricalGame[],
  settlements: SettlementsByGame,
): Map<string, LedgerEntry> {
  const byPlayer = new Map<string, LedgerEntry>();

  // Walk chronologically (historicalGames is most-recent-first; reverse so
  // the "unsettled" list reads oldest-first and stays stable as new games
  // land at the top).
  [...games].reverse().forEach((g) => {
    const settled = settlements.get(g.id);
    g.players.forEach((p) => {
      const key = p.name.toLowerCase();
      // Admin is the hub — they don't contribute to or take from the
      // outstanding pool. Their personal poker performance lands on
      // everyone else's row by definition.
      const live = nightPence(g, p.name);
      if (live === null) return;
      // Skip games with nothing (left) to settle: level on the night, or paid.
      const pence = openPence(live, settled, key);
      if (pence === 0) return;
      let entry = byPlayer.get(key);
      if (!entry) {
        entry = { displayName: p.name, outstandingPence: 0, unsettled: [] };
        byPlayer.set(key, entry);
      } else {
        // Keep the most recent capitalisation so renames propagate.
        entry.displayName = p.name;
      }
      entry.outstandingPence += pence;
      entry.unsettled.push({ gameId: g.id, date: g.date, pence });
    });
  });

  return byPlayer;
}

export type BankerLedger = { banker: string; ledger: Map<string, LedgerEntry> };

/**
 * One ledger for each person who's held the money, whoever does now first. One
 * is all there is until a group picks somebody else.
 */
export function ledgersByBanker(games: readonly HistoricalGame[], settlements: SettlementsByGame): BankerLedger[] {
  const now = bankerHere();
  const nights = new Map<string, { banker: string; games: HistoricalGame[] }>([[now.toLowerCase(), { banker: now, games: [] }]]);
  for (const g of games) {
    const banker = bankerOf(g);
    const theirs = nights.get(banker.toLowerCase());
    if (theirs) theirs.games.push(g);
    else nights.set(banker.toLowerCase(), { banker, games: [g] });
  }
  return [...nights.values()].map((n) => ({ banker: n.banker, ledger: computeLedger(n.games, settlements) }));
}

/** What's to come in and go out altogether, and from how many players. */
export function moneyTotals(ledgers: readonly BankerLedger[]) {
  let inPence = 0, outPence = 0;
  const from = new Set<string>(), to = new Set<string>();
  for (const { ledger } of ledgers) {
    ledger.forEach((e, key) => {
      if (e.outstandingPence < 0) { inPence -= e.outstandingPence; from.add(key); }
      else if (e.outstandingPence > 0) { outPence += e.outstandingPence; to.add(key); }
    });
  }
  return { inPence, outPence, inCount: from.size, outCount: to.size, people: new Set([...from, ...to]).size };
}

/**
 * Convenience: outstanding entry for a single player, or null if they're
 * all-square / never played.
 */
export function ledgerEntryFor(
  ledger: Map<string, LedgerEntry>,
  playerName: string,
): LedgerEntry | null {
  return ledger.get(playerName.toLowerCase()) ?? null;
}

/**
 * Format pence for a player-centric view: positive ⇒ they're owed money,
 * negative ⇒ they owe. Returns a sign + £ amount string ready for render.
 */
export function formatLedgerPence(pence: number): string {
  return formatMoneyPence(pence, { signed: true });
}
