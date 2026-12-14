// B3 full fix: the pure math behind "store the amount at tick time" and
// "detect when a later game edit makes a tick stale".
//
// Pure, I/O-free — kept separate from settlements-db.ts (which does the
// actual reads/writes) so it's trivially unit-testable, same split this
// session used for every other pure-compute/DB-write pairing (e.g.
// game-confirm.ts vs its API route, live-game-diff.ts vs the sync
// controller).

import type { HistoricalGame } from "./historical-games";
import { ADMIN_PLAYER, FOOD_PAYER } from "./local-store";

/**
 * Signed pence this specific player's settlement represents for one game —
 * same sign convention as ledger.ts: negative = the player owes the admin
 * (a "settlement" row), positive = the admin owes the player (a "payout"
 * row). Returns null when there's nothing to settle: the admin themselves
 * (excluded from the ledger — they're the hub, not a participant), a player
 * not on this game's roster, or a zero-sum player (net cancels out food).
 *
 * This is the server-trusted source of truth for "how much does this tick
 * cover" — never take an amount the client claims for itself. It mirrors
 * the exact math `src/app/games/history/[id]/page.tsx` already uses to
 * build its `settlements`/`payouts` arrays (pokerNet minus any food owed,
 * food payer pays no food share to themselves).
 */
export function computeGameSettlementAmountPence(
  game: Pick<HistoricalGame, "players">,
  playerName: string,
): number | null {
  const key = playerName.trim().toLowerCase();
  if (!key) return null;
  if (key === ADMIN_PLAYER.toLowerCase()) return null;
  const player = game.players.find((p) => p.name.toLowerCase() === key);
  if (!player) return null;

  const pokerNet = player.cashOut - player.buyIn;
  const isFoodPayer = key === FOOD_PAYER.toLowerCase();
  const foodOwed = isFoodPayer ? 0 : player.food;
  const combined = pokerNet - foodOwed;
  if (Math.abs(combined) < 0.005) return null;

  return Math.round(combined * 100);
}

/** Display state for a single ticked player, once the live amount is known. */
export type TickStaleness =
  | { stale: false }
  | {
      stale: true;
      /** What the tick actually covered, as a positive amount. */
      paidPence: number;
      /** What's currently owed in the same direction, as a positive amount. */
      nowOwedPence: number;
      /** `nowOwedPence - paidPence`, always positive when `stale` is true. */
      morePence: number;
    };

/**
 * Compare the amount stored at tick time against the amount a fresh,
 * live recompute says is owed right now, and decide whether to show a
 * staleness warning.
 *
 * `storedSignedPence` / `liveSignedPence` both use the ledger.ts sign
 * convention (negative = player owes admin, positive = admin owes player).
 * Deliberately conservative — only flags a warning when:
 *   - the tick is actually set (`settled`),
 *   - both amounts are known (neither is null — an old pre-migration tick,
 *     a game that no longer involves this player, or a column that doesn't
 *     exist yet on this environment all fall back to "not stale"),
 *   - the direction hasn't flipped (a debtor who became a creditor, or vice
 *     versa, isn't a "they now owe more" case — it's a different question
 *     entirely, and the specific wording wouldn't fit), and
 *   - the live amount is strictly greater than what was paid (an edit that
 *     reduces or zeroes out what's owed is not something to nag about —
 *     the player already paid at least as much as they currently owe).
 */
export function computeTickStaleness(
  settled: boolean,
  storedSignedPence: number | null | undefined,
  liveSignedPence: number | null | undefined,
): TickStaleness {
  if (!settled) return { stale: false };
  if (storedSignedPence == null || liveSignedPence == null) return { stale: false };
  if (storedSignedPence === 0 || liveSignedPence === 0) return { stale: false };
  const sameDirection = Math.sign(storedSignedPence) === Math.sign(liveSignedPence);
  if (!sameDirection) return { stale: false };

  const paidPence = Math.abs(storedSignedPence);
  const nowOwedPence = Math.abs(liveSignedPence);
  if (nowOwedPence <= paidPence) return { stale: false };

  return { stale: true, paidPence, nowOwedPence, morePence: nowOwedPence - paidPence };
}
