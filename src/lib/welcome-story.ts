// What a player sees the first time they come in: their own nights so far, or
// how the game works here if they haven't played yet. Pure, no I/O.

import { gameDateKey } from "./format";
import type { HistoricalGame } from "./historical-games";
import { computeRivalRecords, type RivalRecord } from "./rivalries";
import { isWin } from "./win-rule";

/** One night together says nothing about who's the better player. */
const MIN_SHARED = 2;
/** How far back "most nights" looks. */
const RECENT_GAMES = 12;

export type PlayedNight = {
  id: string;
  /** Their name as it's written in the results. */
  name: string;
  /** YYYY-MM-DD */
  date: string;
  buyIn: number;
  cashOut: number;
  net: number;
};

const dateOf = (g: HistoricalGame) => gameDateKey(g.playedAt ?? g.date);

/** Every night someone's played, oldest first, however their name is capitalised. */
export function nightsPlayed(games: HistoricalGame[], player: string): PlayedNight[] {
  const wanted = player.trim().toLowerCase();
  const nights: PlayedNight[] = [];
  for (const g of games) {
    const rows = g.players.filter((p) => p.name.trim().toLowerCase() === wanted);
    if (rows.length === 0) continue;
    const buyIn = rows.reduce((t, p) => t + (p.buyIn || 0), 0);
    const cashOut = rows.reduce((t, p) => t + (p.cashOut || 0), 0);
    nights.push({ id: g.id, name: rows[0].name.trim(), date: dateOf(g), buyIn, cashOut, net: cashOut - buyIn });
  }
  return nights.sort((a, b) => a.date.localeCompare(b.date));
}

export type WelcomeStory = {
  /** Oldest first. */
  nights: PlayedNight[];
  /** Nights they finished up. */
  ahead: number;
  best: PlayedNight;
  /** Whoever they're nearest to being level with. */
  rival: RivalRecord | null;
};

/** Null for someone who hasn't played yet. */
export function buildWelcomeStory(games: HistoricalGame[], player: string): WelcomeStory | null {
  const nights = nightsPlayed(games, player);
  if (nights.length === 0) return null;
  const gap = (r: RivalRecord) => Math.abs(r.ahead - r.behind);
  const [rival] = computeRivalRecords(games, player)
    .filter((r) => r.sharedGames >= MIN_SHARED)
    .sort(
      (a, b) =>
        gap(a) - gap(b) ||
        b.sharedGames - a.sharedGames ||
        Math.abs(a.net - a.opponentNet) - Math.abs(b.net - b.opponentNet) ||
        a.opponent.localeCompare(b.opponent),
    );
  return {
    nights,
    ahead: nights.filter((n) => isWin(n.net)).length,
    best: nights.reduce((a, b) => (b.net > a.net ? b : a)),
    rival: rival ?? null,
  };
}

/** The usual buy-in, place and day, for someone who's never been. */
export type HouseFacts = { buyIn: number | null; place: string | null; weekday: string | null };

/** The most common value; the first one seen wins a tie. */
function usual<T>(values: T[]): T | null {
  const counts = new Map<T, number>();
  for (const v of values) counts.set(v, (counts.get(v) ?? 0) + 1);
  let best: T | null = null;
  for (const [v, n] of counts) if (best === null || n > counts.get(best)!) best = v;
  return best;
}

export function houseFacts(games: HistoricalGame[]): HouseFacts {
  const recent = [...games].sort((a, b) => dateOf(b).localeCompare(dateOf(a))).slice(0, RECENT_GAMES);
  const weekday = (g: HistoricalGame) =>
    new Date(`${dateOf(g)}T12:00:00Z`).toLocaleDateString("en-GB", { weekday: "long", timeZone: "UTC" });
  return {
    buyIn: usual(recent.flatMap((g) => g.players.map((p) => p.buyIn).filter((n) => n > 0))),
    place: usual(recent.map((g) => g.location?.trim()).filter(Boolean)),
    weekday: usual(recent.filter((g) => dateOf(g)).map(weekday)),
  };
}
