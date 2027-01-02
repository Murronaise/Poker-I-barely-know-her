// One-night guests (roadmap M1): an unregistered friend-of-a-friend who plays a
// single game. They sit in that game's player list like anyone else, flagged
// `is_guest` in the database, but they must never reach a lifetime screen.
//
// How that is guaranteed: when games are read from the database (games-db.ts)
// guests are split OFF `HistoricalGame.players` into `HistoricalGame.guests`.
// Every leaderboard, stat, profile, balance and settlement iterates `players`,
// so they skip guests without knowing guests exist. Only the screens about one
// game's own record call `withGuests()` to put them back.

import { formatMoneyPence } from "./money";
import type { HistoricalGame, HistoricalPlayer } from "./historical-games";

/** Longest guest name the live table accepts. */
export const GUEST_NAME_MAX = 30;

/** Put a game's guests back into `players` (each flagged `guest: true`), for
 * screens that show THAT game's whole table: its results, history page, share
 * poster. Returns the game untouched when it had no guests. */
export function withGuests(game: HistoricalGame): HistoricalGame {
  if (!game.guests || game.guests.length === 0) return game;
  const { guests, ...rest } = game;
  return {
    ...rest,
    players: [...game.players, ...guests.map((g) => ({ ...g, guest: true }))],
  };
}

/** One game's whole table, guests included, biggest net (cash-out − buy-in)
 * first. Use this to name a game's winner: `game.players` alone would crown the
 * best registered player even when a guest won more. */
export function rankTable(game: HistoricalGame): (HistoricalPlayer & { net: number })[] {
  return withGuests(game)
    .players.map((p) => ({ ...p, net: p.cashOut - p.buyIn }))
    .sort((a, b) => b.net - a.net);
}

/** Split a flat list of player rows into registered players and guests. */
export function splitGuests<T extends { guest?: boolean }>(
  rows: readonly T[],
): { players: T[]; guests: T[] } {
  const players: T[] = [];
  const guests: T[] = [];
  for (const r of rows) (r.guest ? guests : players).push(r);
  return { players, guests };
}

export type GuestNameCheck = { ok: true; name: string } | { ok: false; error: string };

/**
 * Validate a typed guest name. A guest may not share a name with a registered
 * player (or anyone already at the table): the same name would blur the two
 * in the saved game and in notifications. `registeredNames` is everyone in the
 * `players` table, `tableNames` is who is already in this game.
 */
export function checkGuestName(
  raw: string,
  registeredNames: readonly string[],
  tableNames: readonly string[],
): GuestNameCheck {
  const name = raw.trim().replace(/\s+/g, " ");
  if (!name) return { ok: false, error: "Type the guest's name." };
  if (name.length > GUEST_NAME_MAX) {
    return { ok: false, error: `Keep the name to ${GUEST_NAME_MAX} characters or fewer.` };
  }
  const key = name.toLowerCase();
  if (tableNames.some((n) => n.toLowerCase() === key)) {
    return { ok: false, error: `${name} is already in this game.` };
  }
  if (registeredNames.some((n) => n.toLowerCase() === key)) {
    return {
      ok: false,
      error: `${name} is a registered player. Pick them from the Regulars list instead, or give the guest a different name (e.g. "${name} B").`,
    };
  }
  return { ok: true, name };
}

/** Settle-up text for the guests of a game: they have no account, so the host
 * squares up with them in person, food included (their result never has it in). */
export function guestSettleLine(g: HistoricalPlayer): string {
  const pence = (pounds: number) => Math.round(pounds * 100);
  const due = pence(g.cashOut) - pence(g.buyIn) - pence(g.food);
  const food = g.food > 0 ? `, with ${formatMoneyPence(pence(g.food))} of food` : "";
  if (due === 0) return `all square${food}`;
  return `${due > 0 ? "host pays them" : "they pay the host"} ${formatMoneyPence(Math.abs(due))}${food}`;
}
