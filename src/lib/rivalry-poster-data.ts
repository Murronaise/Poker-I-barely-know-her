// Data assembly for the rivalry share image (/api/share/rivalry, F9's 1st
// sub-pick — "You vs Kai"). Pure and testable without Satori/ImageResponse,
// same split as game-poster-data.ts for the results poster: this module
// decides WHAT the card shows, the route itself only draws it.
//
// Reuses the same head-to-head numbers as the /rivals page
// (src/lib/rivalries.ts) and the same "is this pairing real" gate
// (MIN_SHARED_GAMES_FOR_RIVAL) the profile page's best-opponent/nemesis
// picks already use — not a separately-invented threshold for sharing.

import type { HistoricalGame } from "./historical-games";
import { computeHeadToHead, resolvePlayerName, MIN_SHARED_GAMES_FOR_RIVAL } from "./rivalries";

export type RivalryCardData = {
  a: string;
  b: string;
  /** Each player's net (pounds) across their shared games only. */
  aNetPence: number;
  bNetPence: number;
  sharedGames: number;
  aAhead: number;
  bAhead: number;
  /** Absolute gap between aNetPence and bNetPence. */
  netLeadPence: number;
  /** Name of whoever leads on net (null when it's a dead-even gap). */
  leader: string | null;
  /** Name of whoever has finished ahead more often (null when aAhead === bAhead). */
  gamesLeader: string | null;
};

export type RivalryCardResult = { ok: true; data: RivalryCardData } | { ok: false; reason: "not-found" | "not-enough-history" };

/**
 * Resolves `aName`/`bName` (as typed into the URL — any casing) against the
 * real games list, computes their head-to-head, and decides whether there's
 * enough shared history for a card at all. `minShared` defaults to the same
 * constant the profile page's rivalry picks use.
 */
export function computeRivalryCardData(
  games: HistoricalGame[],
  aName: string | null | undefined,
  bName: string | null | undefined,
  minShared = MIN_SHARED_GAMES_FOR_RIVAL,
): RivalryCardResult {
  const a = resolvePlayerName(games, aName);
  const b = resolvePlayerName(games, bName);
  if (!a || !b || a.toLowerCase() === b.toLowerCase()) return { ok: false, reason: "not-found" };

  const h2h = computeHeadToHead(games, a, b);
  if (h2h.games.length < minShared) return { ok: false, reason: "not-enough-history" };

  const aNetPence = Math.round(h2h.aNet * 100);
  const bNetPence = Math.round(h2h.bNet * 100);
  const netLeadPence = Math.abs(aNetPence - bNetPence);
  const leader = netLeadPence === 0 ? null : aNetPence > bNetPence ? h2h.a : h2h.b;
  const gamesLeader = h2h.aAhead === h2h.bAhead ? null : h2h.aAhead > h2h.bAhead ? h2h.a : h2h.b;

  return {
    ok: true,
    data: {
      a: h2h.a,
      b: h2h.b,
      aNetPence,
      bNetPence,
      sharedGames: h2h.games.length,
      aAhead: h2h.aAhead,
      bAhead: h2h.bAhead,
      netLeadPence,
      leader,
      gamesLeader,
    },
  };
}
