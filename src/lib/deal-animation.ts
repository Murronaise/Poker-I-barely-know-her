// UI-14: the one-time "cards dealt" flourish when a live game starts.
//
// Two small pure pieces live here so they can be unit-tested without a
// browser: the "has this game already been dealt?" memory (a short list in
// localStorage, the same approach as achievement-celebrated.ts) and the
// timing maths for how fast the cards go out.

const KEY = "poker-tracker:dealtGames";
const MAX_KEPT = 100;

/** Attribute the roster rows put on each player's avatar wrapper (the cards fly to it). */
export const DEAL_TARGET_ATTR = "data-deal-target";

/** Omaha: four hole cards each, dealt one at a time round the table. */
export const CARDS_PER_PLAYER = 4;

/** Pause before the first card leaves the deck (the shuffle sound plays here). */
export const DEAL_LEAD_S = 0.45;
/** How long one card takes to fly from the deck to a player. */
export const CARD_FLIGHT_S = 0.6;
/** Breathing space after the last card lands, so the glow rings can finish. */
export const DEAL_TAIL_S = 0.5;

export function loadDealt(): string[] {
  try {
    const raw = localStorage.getItem(KEY);
    const parsed: unknown = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed.filter((k): k is string => typeof k === "string") : [];
  } catch {
    return []; // private mode / garbled value: treat as nothing dealt yet
  }
}

export function markDealt(gameId: string): void {
  try {
    const next = [...loadDealt().filter((k) => k !== gameId), gameId].slice(-MAX_KEPT);
    localStorage.setItem(KEY, JSON.stringify(next));
  } catch {
    // storage unavailable: worst case the flourish replays on a reload
  }
}

/**
 * Deal only on a genuinely new game: nothing restored from a saved copy, and
 * this device hasn't already dealt this game id (a reload of a game whose
 * saved copy was lost must not replay it).
 */
export function shouldDeal(opts: {
  restored: boolean;
  gameId: string;
  dealt?: string[];
  playerCount: number;
}): boolean {
  if (opts.restored || opts.playerCount < 1) return false;
  return !(opts.dealt ?? loadDealt()).includes(opts.gameId);
}

/**
 * Gap between one card leaving and the next. Shrinks as the table grows so a
 * 12-player Omaha deal (48 cards) takes about the same time as a 4-player one
 * rather than half a minute.
 */
export function dealStep(playerCount: number): number {
  const cards = Math.max(1, playerCount) * CARDS_PER_PLAYER;
  return Math.min(0.07, 1.7 / cards);
}

/** When card `round` (0-based) for the player at `seat` (0-based) leaves the deck, in seconds. */
export function cardDelay(seat: number, round: number, playerCount: number): number {
  return DEAL_LEAD_S + (round * playerCount + seat) * dealStep(playerCount);
}

/** Whole animation length in milliseconds, from first paint to unmount. */
export function dealDurationMs(playerCount: number): number {
  const last = cardDelay(playerCount - 1, CARDS_PER_PLAYER - 1, playerCount);
  return Math.ceil((last + CARD_FLIGHT_S + DEAL_TAIL_S) * 1000);
}
