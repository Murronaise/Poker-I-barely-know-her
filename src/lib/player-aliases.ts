// Name merges, applied to game history. Pure and server-safe: no I/O.
//
// The admin "Player Merge" page records "alias -> canonical name" pairs
// (player_aliases). This file is what actually applies them to stats: it
// returns a COPY of the games where every merged name has been replaced by
// its canonical name (and a night where two merged names both played is
// folded into one row), so "Tobby" and "Toby" count as one person on every
// leaderboard, season table, badge and profile.
//
// Use it ONLY for stat views. Money screens (ledger, balances, payouts,
// settlements, reminders, the per-game history page) must keep the names as
// they were written on the night, because what people owe is recorded per
// roster name; renaming those would split or lose debts.

import type { PointsNight, PointsPlayer } from "./points-night";
import type { HistoricalGame, HistoricalPlayer } from "./historical-games";

/** lowercase alias -> canonical display name */
export type AliasMap = Map<string, string>;

/** Build an AliasMap from raw database rows (tolerates stray whitespace/case). */
export function aliasMapFromRows(
  rows: { alias_lower: string; canonical_name: string }[],
): AliasMap {
  const out: AliasMap = new Map();
  for (const r of rows) {
    const key = r.alias_lower?.trim().toLowerCase();
    const canonical = r.canonical_name?.trim();
    if (key && canonical) out.set(key, canonical);
  }
  return out;
}

/** Rows as a plain list, so an AliasMap can travel through a JSON cache. */
export function aliasMapToPairs(aliases: AliasMap): [string, string][] {
  return [...aliases.entries()];
}

export function aliasMapFromPairs(pairs: [string, string][]): AliasMap {
  return new Map(pairs);
}

/** A few hops is plenty; the cap just guards against an A -> B -> A loop. */
const MAX_HOPS = 5;

/**
 * Resolve a name to its canonical form. Case-insensitive; follows a short
 * chain (A -> B -> C) so merging into a name that is itself merged still
 * lands on one person. A name with no alias is returned unchanged.
 */
export function canonicalisePlayerName(name: string, aliases: AliasMap): string {
  let current = name;
  for (let i = 0; i < MAX_HOPS; i++) {
    const next = aliases.get(current.trim().toLowerCase());
    if (!next || next.trim().toLowerCase() === current.trim().toLowerCase()) break;
    current = next;
  }
  return current;
}

/** The same for points nights. Two names for one person in one night add up, like money does. */
export function applyAliasesToPointsNights(nights: PointsNight[], aliases: AliasMap): PointsNight[] {
  if (aliases.size === 0) return nights;
  return nights.map((n) => {
    const merged = new Map<string, PointsPlayer>();
    for (const p of n.players) {
      const name = canonicalisePlayerName(p.name, aliases);
      const same = merged.get(name.toLowerCase());
      merged.set(name.toLowerCase(), same ? { ...same, stacks: same.stacks + p.stacks, chips: same.chips + p.chips, out: undefined } : { ...p, name });
    }
    return { ...n, players: [...merged.values()] };
  });
}

/**
 * Copy of `games` with merged names replaced by their canonical name. If two
 * names that merge into one person both played the same night, their rows are
 * added together (buy-in, cash-out and food) so that night counts once.
 * Returns the same array when there are no merges, so the common case costs
 * nothing.
 */
export function applyAliasesToGames(
  games: HistoricalGame[],
  aliases: AliasMap,
): HistoricalGame[] {
  if (aliases.size === 0) return games;
  return games.map((g) => {
    let changed = false;
    const merged = new Map<string, HistoricalPlayer>();
    const order: string[] = [];
    for (const p of g.players) {
      const name = canonicalisePlayerName(p.name, aliases);
      if (name !== p.name) changed = true;
      const key = name.toLowerCase();
      const existing = merged.get(key);
      if (existing) {
        changed = true;
        existing.buyIn += p.buyIn;
        existing.cashOut += p.cashOut;
        existing.food += p.food;
      } else {
        merged.set(key, { ...p, name });
        order.push(key);
      }
    }
    if (!changed) return g;
    return { ...g, players: order.map((k) => merged.get(k)!) };
  });
}
