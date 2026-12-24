// Tournament nights: everyone pays to enter, plays with the same number of
// chips, and the last one with any left wins.
//
// Everything here is pure: no React, no storage, no clock reads. Money is in
// whole pence; blinds and stacks are in chips, not pounds.
//
// The live copy keeps a `TournamentState` beside the usual players, events and
// timer (`LiveGameSnapshot.tournament`). Buy-ins and winnings are also written
// on the players themselves, so every screen that only knows cash games still
// adds up: money in always equals money out.

import type { BlindLevel } from "./blind-schedule";
import { formatMoney } from "./money";

/** One knock-out. Buying back in keeps the knock-out, because its bounty was won. */
export type KnockOut = {
  player: string;
  /** Who did it. Two or more share the bounty. */
  by: string[];
  /** The player paid again and is still in. */
  boughtBackIn?: true;
};

export type TournamentState = {
  /** Paid into the prizes with each entry. */
  prizePence: number;
  /** On each entry's head. 0 = no bounties. */
  bountyPence: number;
  startingStack: number;
  /** Buying back in is open until this level ends. 0 = not allowed. */
  buyBackLevels: number;
  /** How many places are paid. */
  paidPlaces: 1 | 2 | 3;
  /** In the order they happened. */
  knockOuts: KnockOut[];
  /** After the first break, the big blind also puts in an ante the same size. */
  antes?: true;
  /** Once each, up to the end of the first break: another prize entry's money for another starting stack. */
  topUp?: true;
  /** Who's had theirs. */
  toppedUp?: string[];
  /** The players left agreed to stop and share what's left. */
  shared?: true;
};

export type TournamentResult = {
  name: string;
  /** 1 = won. Players who agreed to share all finish 1st. */
  place: number;
  knockOuts: number;
  prizePence: number;
  bountyPence: number;
  paidPence: number;
};

export const STARTING_STACK = 5000;
const BREAK_MINUTES = 10;

/** Small and big blinds, in chips. Every one can be paid with 25s and up. */
const LADDER: readonly (readonly [number, number])[] = [
  [25, 50],
  [50, 100],
  [75, 150],
  [100, 200],
  [150, 300],
  [200, 400],
  [300, 600],
  [400, 800],
  [600, 1200],
  [800, 1600],
  [1000, 2000],
  [1500, 3000],
  [2000, 4000],
  [3000, 6000],
  [4000, 8000],
  [5000, 10000],
  [8000, 16000],
  [10000, 20000],
];

const PRIZE_SHARES: Record<TournamentState["paidPlaces"], readonly number[]> = {
  1: [100],
  2: [65, 35],
  3: [50, 30, 20],
};

/**
 * Blinds that finish a night of `hours`. A tournament is all but over once
 * there are only 20 big blinds left on the table between everyone, so the
 * levels are timed to get there. The levels carry on past that, in case.
 */
export function levelsForNight(
  hours: number,
  players: number,
  buyBackLevels: number,
  startingStack = STARTING_STACK,
  topUp = false,
): BlindLevel[] {
  // Most people take a top-up, so there are more chips to get through.
  const chips = Math.max(2, players) * startingStack * (topUp ? 1.75 : 1);
  const last = LADDER.findIndex(([, bb]) => bb * 20 >= chips);
  const count = last === -1 ? LADDER.length : last + 1;
  const each = (hours * 60 - BREAK_MINUTES) / count;
  const minutes = Math.max(5, Math.round(each / 5) * 5);
  const breakAfter = buyBackLevels > 0 ? buyBackLevels : 4;
  return LADDER.flatMap(([sb, bb], i): BlindLevel[] =>
    i + 1 === breakAfter
      ? [{ sb, bb, minutes }, { sb, bb, minutes: BREAK_MINUTES, isBreak: true }]
      : [{ sb, bb, minutes }],
  );
}

/** "Level 4" for a place in the schedule: breaks don't count as levels. */
export function levelNumber(levels: readonly BlindLevel[], index: number): number {
  const upTo = levels.slice(0, index + 1).filter((l) => !l.isBreak).length;
  return Math.max(1, upTo + Math.max(0, index - levels.length + 1));
}

/** Whether somebody knocked out now could pay again. It shuts as the level ends, so not in the break after it. */
export function canBuyBackIn(t: TournamentState, levels: readonly BlindLevel[], index: number): boolean {
  if (t.buyBackLevels === 0) return false;
  const level = levelNumber(levels, index);
  const onBreak = levels[index]?.isBreak === true;
  return level < t.buyBackLevels || (level === t.buyBackLevels && !onBreak);
}

const firstBreak = (levels: readonly BlindLevel[]): number => levels.findIndex((l) => l.isBreak === true);

/** The ante the big blind puts in, in chips. 0 when there isn't one. */
export function anteAt(t: TournamentState, levels: readonly BlindLevel[], index: number, bigBlind: number): number {
  const rest = firstBreak(levels);
  return t.antes && rest !== -1 && index > rest && !levels[index]?.isBreak ? bigBlind : 0;
}

/** Top-ups are open until the first break's over. */
export function canTopUp(t: TournamentState, levels: readonly BlindLevel[], index: number): boolean {
  return t.topUp === true && index <= firstBreak(levels);
}

export const hasToppedUp = (t: TournamentState, player: string): boolean => t.toppedUp?.includes(player) ?? false;

/** Give a player their top-up, or take it back if it was a mistake. */
export function switchTopUp(t: TournamentState, players: readonly string[], player: string): TournamentState {
  const had = t.toppedUp ?? [];
  if (had.includes(player)) return { ...t, toppedUp: had.filter((p) => p !== player) };
  return t.topUp && stillIn(t, players).includes(player) ? { ...t, toppedUp: [...had, player] } : t;
}

const topUps = (t: TournamentState, players: readonly string[]): number => players.filter((p) => hasToppedUp(t, p)).length;

/** Everything one player has paid. */
export function paidBy(t: TournamentState, player: string): number {
  return entriesOf(t, player) * entryPence(t) + (hasToppedUp(t, player) ? t.prizePence : 0);
}

/** How many times this player has paid. */
export function entriesOf(t: TournamentState, player: string): number {
  return 1 + t.knockOuts.filter((k) => k.player === player && k.boughtBackIn).length;
}

export function totalEntries(t: TournamentState, players: readonly string[]): number {
  return players.reduce((n, p) => n + entriesOf(t, p), 0);
}

export function entryPence(t: TournamentState): number {
  return t.prizePence + t.bountyPence;
}

export function stillIn(t: TournamentState, players: readonly string[]): string[] {
  const out = new Set(t.knockOuts.filter((k) => !k.boughtBackIn).map((k) => k.player));
  return players.filter((p) => !out.has(p));
}

/** Everyone who's out, best finish first. */
export function finishedPlaces(t: TournamentState, players: readonly string[]): { name: string; place: number }[] {
  const out = t.knockOuts.filter((k) => !k.boughtBackIn && players.includes(k.player));
  return out.map((k, i) => ({ name: k.player, place: players.length - i })).reverse();
}

export function averageStack(t: TournamentState, players: readonly string[]): number {
  const left = stillIn(t, players).length;
  return left === 0 ? 0 : Math.round(((totalEntries(t, players) + topUps(t, players)) * t.startingStack) / left);
}

/**
 * The prizes, first place first. Lower places are rounded down to whole pounds
 * so they're easy to hand over, and the winner gets the rest. Last place is
 * never paid, unless only two are playing for one prize.
 */
export function prizesFor(poolPence: number, paidPlaces: TournamentState["paidPlaces"], players: number): number[] {
  const places = Math.min(paidPlaces, Math.max(1, players - 1)) as TournamentState["paidPlaces"];
  const lower = PRIZE_SHARES[places].slice(1).map((s) => Math.floor((poolPence * s) / 10000) * 100);
  return [poolPence - lower.reduce((a, b) => a + b, 0), ...lower];
}

export function prizePool(t: TournamentState, players: readonly string[]): number {
  return (totalEntries(t, players) + topUps(t, players)) * t.prizePence;
}

/** Split pence evenly, any odd pennies going to the first few. */
function split(pence: number, ways: number): number[] {
  const each = Math.floor(pence / ways);
  return Array.from({ length: ways }, (_, i) => each + (i < pence - each * ways ? 1 : 0));
}

/** Bounties each player has taken so far (not counting the one on their own head). */
export function bountiesWon(t: TournamentState): Map<string, number> {
  const won = new Map<string, number>();
  for (const k of t.knockOuts) {
    const shares = split(t.bountyPence, Math.max(1, k.by.length));
    k.by.forEach((name, i) => won.set(name, (won.get(name) ?? 0) + shares[i]));
  }
  return won;
}

export function knockOutsBy(t: TournamentState, player: string): number {
  return t.knockOuts.filter((k) => k.by.includes(player)).length;
}

/**
 * Knock a player out. Returns the same state when it can't be right: they're
 * already out, nobody did it, or somebody who's out (or themselves) is named.
 */
export function knockOut(
  t: TournamentState,
  players: readonly string[],
  player: string,
  by: readonly string[],
  buysBackIn: boolean,
): TournamentState {
  const left = stillIn(t, players);
  const names = [...new Set(by)];
  if (!left.includes(player) || left.length < 2 || names.length === 0) return t;
  if (names.some((n) => n === player || !left.includes(n))) return t;
  const k: KnockOut = buysBackIn ? { player, by: names, boughtBackIn: true } : { player, by: names };
  return { ...t, knockOuts: [...t.knockOuts, k] };
}

export function undoLastKnockOut(t: TournamentState): TournamentState {
  const { shared, ...rest } = t;
  return shared ? rest : { ...rest, knockOuts: t.knockOuts.slice(0, -1) };
}

export function isFinished(t: TournamentState, players: readonly string[]): boolean {
  return t.shared === true || (players.length > 1 && stillIn(t, players).length === 1);
}

/**
 * Who won what, best finish first, or null while it's still going. Whoever is
 * left keeps the bounty on their own head, so the money out always equals the
 * money in.
 */
export function tournamentResults(t: TournamentState, players: readonly string[]): TournamentResult[] | null {
  if (!isFinished(t, players)) return null;
  const left = stillIn(t, players);
  const prizes = prizesFor(prizePool(t, players), t.paidPlaces, players.length);
  const winnersShare = split(prizes.slice(0, left.length).reduce((a, b) => a + b, 0), left.length);
  const bounties = bountiesWon(t);
  const row = (name: string, place: number, prizePence: number, ownBounty: number): TournamentResult => ({
    name,
    place,
    knockOuts: knockOutsBy(t, name),
    prizePence,
    bountyPence: (bounties.get(name) ?? 0) + ownBounty,
    paidPence: paidBy(t, name),
  });
  return [
    ...left.map((name, i) => row(name, 1, winnersShare[i], t.bountyPence)),
    ...finishedPlaces(t, players).map(({ name, place }) => row(name, place, prizes[place - 1] ?? 0, 0)),
  ];
}

/** What a player's chips mean, in words a new player follows. */
export function stackAdvice(chips: number, bigBlind: number): { blinds: number; words: string; tone: "good" | "careful" | "short" } {
  const blinds = bigBlind > 0 ? Math.floor(chips / bigBlind) : 0;
  if (blinds >= 25) return { blinds, words: "Comfortable, no rush.", tone: "good" };
  if (blinds >= 12) return { blinds, words: "Getting short. Pick a good hand soon.", tone: "careful" };
  return { blinds, words: "Very short. Go all in with the next good hand.", tone: "short" };
}

/** "1st", "2nd", "11th". */
export function ordinal(n: number): string {
  const teen = n % 100 >= 11 && n % 100 <= 13;
  return `${n}${teen ? "th" : (["th", "st", "nd", "rd"][n % 10] ?? "th")}`;
}

const whole = (n: unknown, min: number, max: number): n is number =>
  typeof n === "number" && Number.isInteger(n) && n >= min && n <= max;

/** Read a state back from storage, the cloud or a link. Null for anything that isn't one. */
export function parseTournament(value: unknown): TournamentState | null {
  if (!value || typeof value !== "object") return null;
  const t = value as Partial<TournamentState>;
  if (!whole(t.prizePence, 0, 1_000_000) || !whole(t.bountyPence, 0, 1_000_000)) return null;
  if (t.prizePence + t.bountyPence === 0) return null;
  if (!whole(t.startingStack, 100, 1_000_000) || !whole(t.buyBackLevels, 0, 18) || !whole(t.paidPlaces, 1, 3)) return null;
  if (!Array.isArray(t.knockOuts)) return null;
  const knockOuts: KnockOut[] = [];
  for (const raw of t.knockOuts as unknown[]) {
    const k = raw as Partial<KnockOut> | null;
    if (!k || typeof k.player !== "string" || !Array.isArray(k.by) || !k.by.every((b) => typeof b === "string")) return null;
    knockOuts.push(k.boughtBackIn ? { player: k.player, by: k.by, boughtBackIn: true } : { player: k.player, by: k.by });
  }
  const out: TournamentState = {
    prizePence: t.prizePence,
    bountyPence: t.bountyPence,
    startingStack: t.startingStack,
    buyBackLevels: t.buyBackLevels,
    paidPlaces: t.paidPlaces as TournamentState["paidPlaces"],
    knockOuts,
    ...(t.antes === true ? { antes: true } : {}),
    ...(t.topUp === true ? { topUp: true } : {}),
    ...(Array.isArray(t.toppedUp) ? { toppedUp: t.toppedUp.filter((p) => typeof p === "string") } : {}),
  };
  return t.shared === true ? { ...out, shared: true } : out;
}

/** What's kept with a finished night (`games.tournament`): the places. The money is on the players as usual. */
export type SavedTournament = {
  places: { name: string; place: number; knockOuts: number }[];
};

export function toSavedTournament(results: readonly TournamentResult[]): SavedTournament {
  return { places: results.map(({ name, place, knockOuts }) => ({ name, place, knockOuts })) };
}

export function parseSavedTournament(value: unknown): SavedTournament | null {
  const places = (value as Partial<SavedTournament> | null | undefined)?.places;
  if (!Array.isArray(places)) return null;
  const good = (places as Partial<SavedTournament["places"][number]>[]).filter(
    (p): p is SavedTournament["places"][number] =>
      !!p && typeof p.name === "string" && whole(p.place, 1, 1000) && whole(p.knockOuts, 0, 1000),
  );
  return good.length > 0 ? { places: good.map(({ name, place, knockOuts }) => ({ name, place, knockOuts })) } : null;
}

/** The set-up as it travels to the live page's address: "2000-500-5000-4-3", then "-1-0" for antes and top-ups. */
export function encodeTournamentParam(t: TournamentState): string {
  return [t.prizePence, t.bountyPence, t.startingStack, t.buyBackLevels, t.paidPlaces, ...(t.antes || t.topUp ? [t.antes ? 1 : 0, t.topUp ? 1 : 0] : [])].join("-");
}

export function decodeTournamentParam(param: string | null | undefined): TournamentState | null {
  const parts = (param ?? "").split("-");
  if ((parts.length !== 5 && parts.length !== 7) || !parts.every((p) => /^\d+$/.test(p))) return null;
  const [prizePence, bountyPence, startingStack, buyBackLevels, paidPlaces, antes, topUp] = parts.map(Number);
  return parseTournament({ prizePence, bountyPence, startingStack, buyBackLevels, paidPlaces, knockOuts: [], ...(antes === 1 ? { antes: true } : {}), ...(topUp === 1 ? { topUp: true } : {}) });
}

/**
 * Each player's money, as every other screen expects it: in pounds, buy-in and
 * cash-out. Someone still playing has no cash-out yet; someone out has what
 * they've won so far.
 */
export function moneyOf(t: TournamentState, players: readonly string[]): Map<string, { buyIn: number; cashOut: number | null }> {
  const results = tournamentResults(t, players);
  const left = new Set(stillIn(t, players));
  const bounties = bountiesWon(t);
  const prizes = prizesFor(prizePool(t, players), t.paidPlaces, players.length);
  const places = new Map(finishedPlaces(t, players).map((p) => [p.name, p.place]));
  return new Map(
    players.map((name) => {
      const done = results?.find((r) => r.name === name);
      const won = done
        ? done.prizePence + done.bountyPence
        : left.has(name)
          ? null
          : (prizes[(places.get(name) ?? 0) - 1] ?? 0) + (bounties.get(name) ?? 0);
      return [name, { buyIn: paidBy(t, name) / 100, cashOut: won === null ? null : won / 100 }];
    }),
  );
}

/** Blinds in chips: "1,000 / 2,000". */
export const chipWords = (n: number): string => n.toLocaleString("en-GB");

/** "£25", or "£2.50" when there are pence. */
export const cupMoney = (pence: number): string => formatMoney(pence / 100, { short: true });

/** "Ben", "Ben and Kai", "Ben, Kai and Toby". */
export const listNames = (names: readonly string[]): string =>
  names.length < 2 ? names.join("") : `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}`;

/** Round numbers of chips either side of the average, to tap instead of typing: a half, about average, and half as many again. */
export function chipChoices(average: number): number[] {
  const step = average < 4000 ? 500 : average < 30000 ? 1000 : 5000;
  return [...new Set([0.5, 1, 1.5].map((x) => Math.max(step, Math.round((average * x) / step) * step)))];
}

/** How far off the prizes are. */
export function untilPaidWords(left: number, paid: number): string {
  if (left <= paid) return "Everyone left gets paid";
  const more = left - paid;
  return `${more === 1 ? "One" : more} more out and the rest get paid`;
}
