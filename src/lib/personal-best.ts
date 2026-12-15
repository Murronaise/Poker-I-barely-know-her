// "Personal best" check: did a player's result in one game beat their own
// biggest single-night win from every other game? Same measure the Stats
// page's "Biggest Single-Night Win" record uses (cashOut - buyIn, one player,
// one night), just asked per player instead of across the whole group.
//
// Pure: callers apply player-name aliases to the games first, so "Tobby" and
// "Toby" are one person here.

import type { HistoricalGame } from "./historical-games";

export type PersonalBest = {
  /** Name as written in this game's roster. */
  player: string;
  /** This night's win, in pence. */
  netPence: number;
  /** Their previous biggest win in pence (0 if they'd never won before). */
  previousBestPence: number;
};

const key = (name: string): string => name.trim().toLowerCase();
const netPence = (p: { buyIn: number; cashOut: number }): number =>
  Math.round((p.cashOut - p.buyIn) * 100);

/**
 * Players whose result in `game` is a new all-time single-night win for them.
 *
 * A record needs all of: a real win (net above zero), at least one earlier
 * game of their own (a debut can't beat "their" best), and a result strictly
 * above anything they've done in `otherGames`, so a tie is not a record.
 * `otherGames` should not contain `game` itself (it is skipped by id anyway).
 */
export function personalBests(game: HistoricalGame, otherGames: readonly HistoricalGame[]): PersonalBest[] {
  const bestBefore = new Map<string, number>();
  for (const g of otherGames) {
    if (g.id === game.id) continue;
    for (const p of g.players) {
      const k = key(p.name);
      const net = netPence(p);
      const prev = bestBefore.get(k);
      if (prev === undefined || net > prev) bestBefore.set(k, net);
    }
  }

  const out: PersonalBest[] = [];
  const seen = new Set<string>();
  for (const p of game.players) {
    const k = key(p.name);
    if (seen.has(k)) continue;
    seen.add(k);
    const net = netPence(p);
    const prev = bestBefore.get(k);
    if (prev === undefined || net <= 0 || net <= prev) continue;
    out.push({ player: p.name, netPence: net, previousBestPence: Math.max(prev, 0) });
  }
  return out;
}
