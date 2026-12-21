// Head-to-head rivalries, computed from the effective games list
// (game-store.ts `fetchEffectiveGames`). Pure and server-safe: no I/O, no
// browser APIs. Test games never reach this module because they are never
// written to `games` / `game_players` (see test-games.ts).
//
// "Net" is poker net only (cash-out minus buy-in), the same as every other
// stat on the site; food is settled separately and left out.
//
// Names are matched case-insensitively ("toby" == "Toby"); the display name
// is the casing used in the player's most recent game.

import type { HistoricalGame } from "./historical-games";

/** A sliver either side of zero counts as level (matches leaderboard-data). */
const EPS = 0.005;

/** Rivals on a profile need at least this many shared games to qualify. */
export const MIN_SHARED_GAMES_FOR_RIVAL = 3;

const key = (name: string) => name.trim().toLowerCase();

/** 1 if net `a` beat net `b`, -1 if it lost to it, 0 if level (within EPS). */
export function compareNets(a: number, b: number): 1 | -1 | 0 {
  const diff = a - b;
  return diff > EPS ? 1 : diff < -EPS ? -1 : 0;
}

/** Per-game nets keyed by lower-cased name (a name listed twice is summed). */
function netsByPlayer(game: HistoricalGame): Map<string, number> {
  const nets = new Map<string, number>();
  for (const p of game.players ?? []) {
    if (!p?.name) continue;
    const k = key(p.name);
    nets.set(k, (nets.get(k) ?? 0) + (p.cashOut ?? 0) - (p.buyIn ?? 0));
  }
  return nets;
}

/** Oldest first. game-store serves newest first, so this is a reverse. */
function chronological(games: HistoricalGame[]): HistoricalGame[] {
  return [...(games ?? [])].reverse();
}

/** lower-cased name -> display name (casing from the newest game). */
function displayNames(games: HistoricalGame[]): Map<string, string> {
  const names = new Map<string, string>();
  for (const g of games ?? []) {
    for (const p of g?.players ?? []) {
      if (p?.name && !names.has(key(p.name))) names.set(key(p.name), p.name.trim());
    }
  }
  return names;
}

export type RivalPlayer = { name: string; games: number };

/** Every player who has played, most games first, then by name. */
export function listRivalPlayers(games: HistoricalGame[]): RivalPlayer[] {
  const names = displayNames(games);
  const counts = new Map<string, number>();
  for (const g of games ?? []) {
    for (const k of netsByPlayer(g).keys()) counts.set(k, (counts.get(k) ?? 0) + 1);
  }
  return [...counts.entries()]
    .map(([k, n]) => ({ name: names.get(k) ?? k, games: n }))
    .sort((a, b) => b.games - a.games || a.name.localeCompare(b.name));
}

/** Resolve a name typed into a URL to the player's display name, or null. */
export function resolvePlayerName(games: HistoricalGame[], name: string | undefined | null): string | null {
  if (!name) return null;
  const k = key(name.replace(/-/g, " "));
  const names = displayNames(games);
  return names.get(k) ?? names.get(key(name)) ?? null;
}

export type SharedGame = {
  id: string;
  date: string;
  aNet: number;
  bNet: number;
  /** aNet - bNet: positive when A finished ahead. */
  diff: number;
  /** Running totals over shared games up to and including this one. */
  aCumulative: number;
  bCumulative: number;
};

export type HeadToHead = {
  a: string;
  b: string;
  /** Oldest first. */
  games: SharedGame[];
  aNet: number;
  bNet: number;
  /** Games where A's net beat B's net, and vice versa. */
  aAhead: number;
  bAhead: number;
  level: number;
  /** The shared game with the widest gap between the two nets. */
  biggestSwing: SharedGame | null;
};

/** Head-to-head between two players over the games they both played. */
export function computeHeadToHead(games: HistoricalGame[], a: string, b: string): HeadToHead {
  const names = displayNames(games);
  const ka = key(a);
  const kb = key(b);
  const result: HeadToHead = {
    a: names.get(ka) ?? a,
    b: names.get(kb) ?? b,
    games: [],
    aNet: 0,
    bNet: 0,
    aAhead: 0,
    bAhead: 0,
    level: 0,
    biggestSwing: null,
  };
  if (ka === kb) return result;

  for (const g of chronological(games)) {
    const nets = netsByPlayer(g);
    const aNet = nets.get(ka);
    const bNet = nets.get(kb);
    if (aNet === undefined || bNet === undefined) continue;
    result.aNet += aNet;
    result.bNet += bNet;
    const diff = aNet - bNet;
    const outcome = compareNets(aNet, bNet);
    if (outcome > 0) result.aAhead++;
    else if (outcome < 0) result.bAhead++;
    else result.level++;
    const shared: SharedGame = {
      id: g.id,
      date: g.date,
      aNet,
      bNet,
      diff,
      aCumulative: result.aNet,
      bCumulative: result.bNet,
    };
    result.games.push(shared);
    if (!result.biggestSwing || Math.abs(diff) > Math.abs(result.biggestSwing.diff)) {
      result.biggestSwing = shared;
    }
  }
  return result;
}

export type RivalRecord = {
  opponent: string;
  sharedGames: number;
  /** The player's own net across the games shared with this opponent. */
  net: number;
  /** The opponent's net across the same games. */
  opponentNet: number;
  /** Games the player finished ahead of / behind this opponent. */
  ahead: number;
  behind: number;
};

/** One record per opponent the player has shared a table with. */
export function computeRivalRecords(games: HistoricalGame[], player: string): RivalRecord[] {
  const names = displayNames(games);
  const kp = key(player);
  const byOpp = new Map<string, RivalRecord>();
  for (const g of games ?? []) {
    const nets = netsByPlayer(g);
    const mine = nets.get(kp);
    if (mine === undefined) continue;
    for (const [ko, theirs] of nets) {
      if (ko === kp) continue;
      let r = byOpp.get(ko);
      if (!r) {
        r = { opponent: names.get(ko) ?? ko, sharedGames: 0, net: 0, opponentNet: 0, ahead: 0, behind: 0 };
        byOpp.set(ko, r);
      }
      r.sharedGames++;
      r.net += mine;
      r.opponentNet += theirs;
      const outcome = compareNets(mine, theirs);
      if (outcome > 0) r.ahead++;
      else if (outcome < 0) r.behind++;
    }
  }
  return [...byOpp.values()];
}

export type PlayerRivals = {
  /** Most profit for the player in games shared with this opponent. */
  best: RivalRecord | null;
  /** Least profit (biggest loss) in games shared with this opponent. */
  nemesis: RivalRecord | null;
};

/**
 * Best opponent and nemesis for a profile. Only opponents with at least
 * `minShared` shared games qualify, so one big night doesn't decide it;
 * if nobody qualifies yet, every opponent is considered. Best needs a
 * positive net and nemesis a negative one, otherwise that slot is null.
 */
export function computePlayerRivals(
  games: HistoricalGame[],
  player: string,
  minShared = MIN_SHARED_GAMES_FOR_RIVAL,
): PlayerRivals {
  const all = computeRivalRecords(games, player);
  const qualified = all.filter((r) => r.sharedGames >= minShared);
  const pool = qualified.length > 0 ? qualified : all;
  // Ties: more shared games first, then name, so the pick is stable.
  const byNet = [...pool].sort(
    (x, y) => y.net - x.net || y.sharedGames - x.sharedGames || x.opponent.localeCompare(y.opponent),
  );
  const best = byNet[0] && byNet[0].net > EPS ? byNet[0] : null;
  const worst = byNet[byNet.length - 1];
  const nemesis = worst && worst.net < -EPS && worst !== best ? worst : null;
  return { best, nemesis };
}

export type RivalryPair = { a: string; b: string; sharedGames: number };

/** Pairs who've shared the most tables, for the picker's suggestions. */
export function topRivalryPairs(games: HistoricalGame[], limit = 6): RivalryPair[] {
  const names = displayNames(games);
  const counts = new Map<string, number>();
  for (const g of games ?? []) {
    const ks = [...netsByPlayer(g).keys()].sort();
    for (let i = 0; i < ks.length; i++) {
      for (let j = i + 1; j < ks.length; j++) {
        const pair = `${ks[i]}\u0000${ks[j]}`;
        counts.set(pair, (counts.get(pair) ?? 0) + 1);
      }
    }
  }
  return [...counts.entries()]
    .map(([pair, n]) => {
      const [ka, kb] = pair.split("\u0000");
      return { a: names.get(ka) ?? ka, b: names.get(kb) ?? kb, sharedGames: n };
    })
    .sort((x, y) => y.sharedGames - x.sharedGames || x.a.localeCompare(y.a) || x.b.localeCompare(y.b))
    .slice(0, limit);
}

/** URL for the head-to-head page. */
export function rivalsHref(a: string, b?: string | null): string {
  const params = new URLSearchParams({ a });
  if (b) params.set("b", b);
  return `/rivals?${params.toString()}`;
}
