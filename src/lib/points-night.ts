// A points night: no money. Everyone starts with the same chips, and where they
// finish counts towards Top of the League, exactly as on a money night.
//
// Its players never have a buy-in or a cash-out. Chips live here, so nothing
// that adds up pounds can count them.

import { gameDateKey } from "./format";

/** One player at a points table. */
export type PointsSeat = {
  /** How many starting stacks they've had. */
  stacks: number;
  /** Set once they're out: 1 for the first to go, and so on up. */
  out?: number;
};

/** What a live points night adds to the saved table (see live-game-store.ts). */
export type PointsState = { chips: number; seats: Record<string, PointsSeat> };

export type PointsPlayer = { name: string; stacks: number; chips: number; out?: number; guest?: boolean };

/** A finished points night. */
export type PointsNight = {
  id: string;
  playedAt: string;
  minutes: number;
  location: string;
  startingChips: number;
  players: PointsPlayer[];
};

export type PointsPlacing = PointsPlayer & {
  place: number;
  /** One for turning up and one for everybody they beat. Null for a guest, who isn't in the league. */
  points: number | null;
};

export const STACK_CHOICES = [1000, 2500, 5000, 10000];
export const USUAL_STACK = 1000;

const whole = (v: unknown, min: number, max: number): number | null =>
  typeof v === "number" && Number.isInteger(v) && v >= min && v <= max ? v : null;

/** "2,500" */
export const chipCount = (n: number): string => Math.round(n).toLocaleString("en-GB");

/** Games tend to end around when the whole table has this many big blinds between them. */
const LAST_BIG_BLINDS = 20;

/**
 * Roughly when it'll be over, to the nearest ten minutes, while the blinds
 * double every level. A rule of thumb: null once it could end any time.
 */
export function likelyFinish(chips: number, bigBlind: number, levelEndsAt: number, levelSeconds: number): Date | null {
  if (!(chips > 0 && bigBlind > 0 && levelSeconds > 0)) return null;
  const levels = Math.ceil(Math.log2(chips / LAST_BIG_BLINDS / bigBlind));
  if (levels < 1) return null;
  const ten = 600_000;
  return new Date(Math.round((levelEndsAt + (levels - 1) * levelSeconds * 1000) / ten) * ten);
}

/** The starting blinds for a stack: a hundredth and a fiftieth of it, so everyone has 50 big blinds. */
export const blindsFor = (chips: number): { sb: number; bb: number } => {
  const sb = Math.max(1, Math.round(chips / 100));
  return { sb, bb: sb * 2 };
};

export function startPoints(chips: number, names: readonly string[]): PointsState {
  return { chips, seats: Object.fromEntries(names.map((n) => [n, { stacks: 1 }])) };
}

/** The `points` web address value: the starting stack. */
export function stackFromParam(value: string | null): number | null {
  return value && /^\d{1,7}$/.test(value) ? whole(Number(value), 1, 1_000_000) : null;
}

/** A saved table's points, or null if there aren't any or they make no sense. */
export function parsePoints(value: unknown): PointsState | null {
  if (!value || typeof value !== "object") return null;
  const v = value as { chips?: unknown; seats?: unknown };
  const chips = whole(v.chips, 1, 1_000_000);
  if (chips === null || !v.seats || typeof v.seats !== "object" || Array.isArray(v.seats)) return null;
  const seats: [string, PointsSeat][] = [];
  for (const [name, raw] of Object.entries(v.seats as Record<string, { stacks?: unknown; out?: unknown } | null>)) {
    const stacks = whole(raw?.stacks, 1, 1000);
    if (stacks === null) return null;
    const out = whole(raw?.out, 1, 100_000);
    seats.push([name, out === null ? { stacks } : { stacks, out }]);
  }
  return { chips, seats: Object.fromEntries(seats) };
}

const seatOf = (s: PointsState, name: string): PointsSeat => (Object.hasOwn(s.seats, name) ? s.seats[name] : { stacks: 1 });
const withSeat = (s: PointsState, name: string, seat: PointsSeat): PointsState => ({ ...s, seats: { ...s.seats, [name]: seat } });

export const isOut = (s: PointsState, name: string): boolean => seatOf(s, name).out !== undefined;
export const stacksOf = (s: PointsState, name: string): number => seatOf(s, name).stacks;
export const stillPlaying = (s: PointsState, names: readonly string[]): string[] => names.filter((n) => !isOut(s, n));
/** Every chip on the table. */
export const chipsInPlay = (s: PointsState, names: readonly string[]): number =>
  names.reduce((sum, n) => sum + stacksOf(s, n) * s.chips, 0);

export function putOut(s: PointsState, name: string): PointsState {
  if (isOut(s, name)) return s;
  const last = Math.max(0, ...Object.values(s.seats).map((x) => x.out ?? 0));
  return withSeat(s, name, { stacks: stacksOf(s, name), out: last + 1 });
}

/** Undoes going out: same stacks as before. */
export const putBack = (s: PointsState, name: string): PointsState => withSeat(s, name, { stacks: stacksOf(s, name) });
/** Another starting stack, and back in if they were out. */
export const anotherStack = (s: PointsState, name: string): PointsState => withSeat(s, name, { stacks: stacksOf(s, name) + 1 });

export function takeStackBack(s: PointsState, name: string, wasOut?: number): PointsState {
  const seat = { stacks: Math.max(1, stacksOf(s, name) - 1) };
  return withSeat(s, name, wasOut === undefined ? seat : { ...seat, out: wasOut });
}

/** As if they'd never sat down. */
export const withoutPlayer = (s: PointsState, name: string): PointsState => ({
  ...s,
  seats: Object.fromEntries(Object.entries(s.seats).filter(([n]) => n !== name)),
});

/** Everyone's result, from the chips counted at the end. Anyone out has none. */
export function finishPoints(
  s: PointsState,
  players: readonly { name: string; guest?: boolean }[],
  counted: Readonly<Record<string, number>>,
): PointsPlayer[] {
  return players.map(({ name, guest }) => {
    const { stacks, out } = seatOf(s, name);
    return {
      name,
      stacks,
      chips: out !== undefined ? 0 : (counted[name] ?? 0),
      ...(out !== undefined ? { out } : {}),
      ...(guest ? { guest } : {}),
    };
  });
}

/**
 * Who came where. Chips won, less the stacks they had, like profit on a money
 * night. Level on that, whoever lasted longer is ahead.
 */
export function placings(players: readonly PointsPlayer[], startingChips: number): PointsPlacing[] {
  const won = (p: PointsPlayer) => p.chips - p.stacks * startingChips;
  const ahead = (a: PointsPlayer, b: PointsPlayer) =>
    won(b) - won(a) || (a.out === b.out ? 0 : (b.out ?? Infinity) - (a.out ?? Infinity));
  return [...players]
    .sort((a, b) => ahead(a, b) || a.name.localeCompare(b.name))
    .map((p) => ({
      ...p,
      place: 1 + players.filter((o) => ahead(o, p) < 0).length,
      points: p.guest ? null : 1 + players.filter((o) => !o.guest && ahead(p, o) < 0).length,
    }));
}

export type PointsRow = {
  id: string;
  played_at: string;
  minutes: number;
  location: string;
  starting_chips: number;
  players: unknown;
};

export function pointsNightFromRow(row: PointsRow): PointsNight | null {
  const startingChips = whole(row.starting_chips, 1, 1_000_000);
  if (startingChips === null || !Array.isArray(row.players) || !Number.isFinite(Date.parse(row.played_at))) return null;
  const players: PointsPlayer[] = [];
  for (const raw of row.players as ({ name?: unknown; stacks?: unknown; chips?: unknown; out?: unknown; guest?: unknown } | null)[]) {
    const name = typeof raw?.name === "string" ? raw.name.trim() : "";
    const chips = whole(raw?.chips, 0, 1_000_000_000);
    if (!name || chips === null) return null;
    const out = whole(raw?.out, 1, 100_000);
    players.push({
      name,
      chips,
      stacks: whole(raw?.stacks, 1, 1000) ?? 1,
      ...(out === null ? {} : { out }),
      ...(raw?.guest === true ? { guest: true } : {}),
    });
  }
  return {
    id: row.id,
    playedAt: row.played_at,
    minutes: whole(row.minutes, 0, 100_000) ?? 0,
    location: row.location ?? "",
    startingChips,
    players,
  };
}

/** Why a night can't be saved, or null if it can. */
export function whyNotSaved(players: readonly PointsPlayer[], startingChips: number): string | null {
  if (players.length < 2) return "It takes at least two players.";
  const names = new Set(players.map((p) => p.name.trim().toLowerCase()));
  if (names.size !== players.length || names.has("")) return "Everyone needs a name of their own.";
  if (players.some((p) => !Number.isInteger(p.chips) || p.chips < 0)) return "Chips have to be whole numbers.";
  const gap = players.reduce((sum, p) => sum + p.chips - p.stacks * startingChips, 0);
  return gap === 0 ? null : `The chips are ${chipCount(Math.abs(gap))} ${gap > 0 ? "over" : "short"}.`;
}

export type PointsRecord = { played: number; won: number; points: number };

/** How a player's done over every points night, or null if they've not played one. A shared win counts. */
export function pointsRecord(nights: readonly PointsNight[], player: string): PointsRecord | null {
  const who = player.toLowerCase();
  const record = { played: 0, won: 0, points: 0 };
  for (const night of nights) {
    const mine = placings(night.players, night.startingChips).find((p) => !p.guest && p.name.toLowerCase() === who);
    if (!mine) continue;
    record.played += 1;
    record.points += mine.points ?? 0;
    if (mine.place === 1) record.won += 1;
  }
  return record.played > 0 ? record : null;
}

/** Who won the most of some points nights, or null if there weren't any. A shared win counts for both. */
export function pointsYear(nights: readonly PointsNight[]): { nights: number; wins: number; best: string[] } | null {
  const wins = new Map<string, number>();
  for (const night of nights)
    for (const p of placings(night.players, night.startingChips)) if (p.place === 1) wins.set(p.name, (wins.get(p.name) ?? 0) + 1);
  const most = Math.max(0, ...wins.values());
  return most === 0 ? null : { nights: nights.length, wins: most, best: [...wins.keys()].filter((n) => wins.get(n) === most).sort() };
}

/** Money and points nights in one list, newest first. Both come newest first; the same day, points nights lead. */
export function nightsInOrder<G extends { date: string }>(
  games: readonly G[],
  nights: readonly PointsNight[],
): ({ game: G } | { night: PointsNight })[] {
  const list: ({ game: G } | { night: PointsNight })[] = [];
  let i = 0;
  for (const game of games) {
    while (i < nights.length && pointsNightDate(nights[i]) >= gameDateKey(game.date)) list.push({ night: nights[i++] });
    list.push({ game });
  }
  return [...list, ...nights.slice(i).map((night) => ({ night }))];
}

/** The night's London date, "2026-12-26", for putting it in a season. */
export const pointsNightDate = (n: PointsNight): string => gameDateKey(new Date(n.playedAt));
