// AN2: the one-time drumroll reveal of the night's standings on the results
// screen. The pure pieces live here so they can be unit-tested without a
// browser: the "has this game already been revealed?" memory (a short list in
// localStorage, the same approach as deal-animation.ts) and the timing maths.

const KEY = "poker-tracker:revealedResults";
const MAX_KEPT = 100;

/** Pause before the first (last-placed) row lands. */
export const REVEAL_LEAD_S = 0.4;
/** The longest gap between two rows landing. */
export const MAX_STEP_S = 0.32;
/** The most time spent getting from last place up to the last non-winner. */
export const CLIMB_BUDGET_S = 2.2;
/** The held breath before the winner lands. */
export const DRUMROLL_S = 0.9;
/** How long the winner's glow runs before the screen settles. */
export const WINNER_TAIL_S = 1.4;
/** Settle time when there's no winner to celebrate (everyone broke even). */
export const PLAIN_TAIL_S = 0.5;

export function loadRevealed(): string[] {
  try {
    const raw = localStorage.getItem(KEY);
    const parsed: unknown = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed.filter((k): k is string => typeof k === "string") : [];
  } catch {
    return []; // private mode / garbled value: treat as nothing revealed yet
  }
}

export function markRevealed(gameId: string): void {
  try {
    const next = [...loadRevealed().filter((k) => k !== gameId), gameId].slice(-MAX_KEPT);
    localStorage.setItem(KEY, JSON.stringify(next));
  } catch {
    // storage unavailable: worst case the reveal replays
  }
}

/** Reveal once per game on this device. */
export function shouldReveal(opts: {
  gameId: string;
  playerCount: number;
  revealed?: string[];
}): boolean {
  if (opts.playerCount < 1) return false;
  return !(opts.revealed ?? loadRevealed()).includes(opts.gameId);
}

export type RevealSchedule = {
  /** When each row lands, in seconds, in the same order as the standings. */
  delays: number[];
  /** How many rows at the top share the biggest win (0 if nobody is up). */
  winners: number;
  /** When the winner lands, or null if nobody is up. */
  winnerAt: number | null;
  /** When the whole show is over, in seconds. */
  totalS: number;
};

/**
 * Last place lands first, climbing to the top; the biggest winner (or winners,
 * if level to the penny) lands last after a drumroll. The climb speeds up for
 * big tables so 12 players take about as long as 6.
 *
 * @param nets every player's profit or loss, biggest first
 */
export function revealSchedule(nets: number[]): RevealSchedule {
  const pence = nets.map((n) => Math.round(n * 100));
  const winners = pence.length && pence[0] > 0 ? pence.filter((p) => p === pence[0]).length : 0;
  const climbers = pence.length - winners;
  const step = climbers > 1 ? Math.min(MAX_STEP_S, CLIMB_BUDGET_S / (climbers - 1)) : 0;
  const climbEnd = REVEAL_LEAD_S + Math.max(0, climbers - 1) * step;
  const winnerAt = winners ? (climbers ? climbEnd : REVEAL_LEAD_S) + DRUMROLL_S : null;
  const delays = pence.map((_, i) =>
    winnerAt !== null && i < winners ? winnerAt : REVEAL_LEAD_S + (pence.length - 1 - i) * step,
  );
  return {
    delays,
    winners,
    winnerAt,
    totalS: winnerAt !== null ? winnerAt + WINNER_TAIL_S : climbEnd + PLAIN_TAIL_S,
  };
}
