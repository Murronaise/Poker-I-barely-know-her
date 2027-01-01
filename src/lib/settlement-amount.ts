// B3 full fix: the pure math behind "store the amount at tick time" and
// "detect when a later game edit makes a tick stale".
//
// Pure, I/O-free — kept separate from settlements-db.ts (which does the
// actual reads/writes) so it's trivially unit-testable, same split this
// session used for every other pure-compute/DB-write pairing (e.g.
// game-confirm.ts vs its API route, live-game-diff.ts vs the sync
// controller).

import { nightPence } from "./night-money";
import type { HistoricalGame } from "./historical-games";

/**
 * Signed pence this specific player's settlement represents for one game —
 * same sign convention as ledger.ts: negative = the player owes the admin
 * (a "settlement" row), positive = the admin owes the player (a "payout"
 * row). Returns null when there's nothing to settle: the admin themselves
 * (excluded from the ledger — they're the hub, not a participant), a player
 * not on this game's roster, or a zero-sum player (net cancels out food).
 *
 * This is the server-trusted source of truth for "how much does this tick
 * cover" — never take an amount the client claims for itself. The sum itself is
 * in night-money.ts, which the night's own page uses too.
 */
export function computeGameSettlementAmountPence(
  game: Pick<HistoricalGame, "players" | "guests" | "banker" | "foodPayer">,
  playerName: string,
): number | null {
  // A level night has nothing to settle.
  return nightPence(game, playerName) || null;
}

/** Display state for a single ticked player, once the live amount is known. */
export type TickStaleness =
  | { stale: false }
  | {
      stale: true;
      /** What the tick actually covered, as a positive amount. */
      paidPence: number;
      /**
       * What the later edit left open, signed like ledger.ts: negative = the
       * player still owes the host, positive = the host owes the player.
       */
      openPence: number;
    };

/**
 * Has the game been edited since this tick, so that it no longer settles the
 * player? Same rule as `openPence` in ledger.ts, so this page and every
 * balance in the app agree. Either direction counts: someone who now owes
 * less has overpaid, and a loser edited into a winner is owed the lot back.
 *
 * Never stale when the amount wasn't recorded (ticks from before
 * `settled_amount_pence` existed).
 */
export function computeTickStaleness(
  settled: boolean,
  storedSignedPence: number | null | undefined,
  liveSignedPence: number | null | undefined,
): TickStaleness {
  if (!settled || storedSignedPence == null || liveSignedPence == null) return { stale: false };
  const open = liveSignedPence - storedSignedPence;
  if (open === 0) return { stale: false };
  return { stale: true, paidPence: Math.abs(storedSignedPence), openPence: open };
}

/**
 * What's still to change hands on one line of a night, signed like the line itself: all of it with no tick,
 * nothing once it's ticked, or what a later edit left open.
 */
export function stillOpenPence(tick: { settledAmountPence?: number | null } | null | undefined, liveSignedPence: number): number {
  if (!tick) return liveSignedPence;
  const staleness = computeTickStaleness(true, tick.settledAmountPence, liveSignedPence);
  return staleness.stale ? staleness.openPence : 0;
}
