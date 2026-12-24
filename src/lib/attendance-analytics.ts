// Admin attendance analytics (roadmap M4). Everything here is worked out from
// the games the app already has (who sat at each table, and on what date) —
// no new tables. Pure functions only, so they're easy to test; the page in
// src/app/admin/attendance/page.tsx feeds them the merged-name stat games.

import { gameDateKey } from "./format";
import type { HistoricalGame } from "./historical-games";

/** Any night people sat down for, whether it was for money or points. */
export type NightPlayed = Pick<HistoricalGame, "date" | "playedAt"> & { players: { name: string }[] };

const WEEKDAY_NAMES = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"] as const;
const MONTHS_SHORT = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"] as const;

/** One finished game boiled down to what attendance needs. */
type Session = {
  /** "YYYY-MM-DD" */
  dateKey: string;
  /** Lower-cased player names at the table that night (each counted once). */
  names: Map<string, string>;
};

function toSessions(games: NightPlayed[]): Session[] {
  const out: Session[] = [];
  for (const g of games) {
    const dateKey = gameDateKey(g.playedAt ?? g.date);
    if (!dateKey) continue;
    const names = new Map<string, string>();
    for (const p of g.players) {
      const key = p.name.trim().toLowerCase();
      if (key && !names.has(key)) names.set(key, p.name.trim());
    }
    if (names.size === 0) continue;
    out.push({ dateKey, names });
  }
  return out.sort((a, b) => a.dateKey.localeCompare(b.dateKey));
}

/** Whole days between two "YYYY-MM-DD" keys (b - a). */
function daysBetween(aKey: string, bKey: string): number {
  const [ay, am, ad] = aKey.split("-").map(Number);
  const [by, bm, bd] = bKey.split("-").map(Number);
  return Math.round((Date.UTC(by, bm - 1, bd) - Date.UTC(ay, am - 1, ad)) / 86_400_000);
}

function weekdayOf(dateKey: string): number {
  const [y, m, d] = dateKey.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d)).getUTCDay();
}

// ---------------------------------------------------------------------------
// Who hasn't played lately
// ---------------------------------------------------------------------------

export type PlayerAbsence = {
  name: string;
  /** "YYYY-MM-DD" of their latest game, or null if they've never played. */
  lastPlayedKey: string | null;
  /** Whole weeks since that game (rounded down); null if never played. */
  weeksAgo: number | null;
  /** Games they've played in total. */
  gamesPlayed: number;
};

/**
 * Everyone on the roster with when they last sat down, longest absence first
 * (people who've never played come last — they're a different story from
 * someone who has drifted away). `rosterNames` should already have name
 * merges applied; anyone who has played but isn't listed is added.
 * `todayKey` is the UK calendar day, "YYYY-MM-DD".
 */
export function playerAbsences(
  games: NightPlayed[],
  rosterNames: string[],
  todayKey: string,
): PlayerAbsence[] {
  const sessions = toSessions(games);
  const people = new Map<string, { name: string; last: string | null; played: number }>();
  for (const n of rosterNames) {
    const key = n.trim().toLowerCase();
    if (key && !people.has(key)) people.set(key, { name: n.trim(), last: null, played: 0 });
  }
  for (const s of sessions) {
    for (const [key, name] of s.names) {
      let p = people.get(key);
      if (!p) {
        p = { name, last: null, played: 0 };
        people.set(key, p);
      }
      p.played += 1;
      if (!p.last || s.dateKey > p.last) p.last = s.dateKey;
    }
  }
  const rows: PlayerAbsence[] = [...people.values()].map((p) => ({
    name: p.name,
    lastPlayedKey: p.last,
    weeksAgo: p.last ? Math.max(0, Math.floor(daysBetween(p.last, todayKey) / 7)) : null,
    gamesPlayed: p.played,
  }));
  return rows.sort((a, b) => {
    if (a.lastPlayedKey === null && b.lastPlayedKey === null) return a.name.localeCompare(b.name);
    if (a.lastPlayedKey === null) return 1;
    if (b.lastPlayedKey === null) return -1;
    return a.lastPlayedKey.localeCompare(b.lastPlayedKey) || a.name.localeCompare(b.name);
  });
}

// ---------------------------------------------------------------------------
// Turnout by weekday
// ---------------------------------------------------------------------------

export type WeekdayTurnout = {
  /** 0 = Sunday … 6 = Saturday */
  day: number;
  label: string;
  short: string;
  games: number;
  /** Average players per game on this weekday (0 when there were none). */
  avgPlayers: number;
};

/** All seven weekdays, Monday first, including the ones nobody has ever played on. */
export function weekdayTurnout(games: NightPlayed[]): WeekdayTurnout[] {
  const totals = Array.from({ length: 7 }, () => ({ games: 0, players: 0 }));
  for (const s of toSessions(games)) {
    const t = totals[weekdayOf(s.dateKey)];
    t.games += 1;
    t.players += s.names.size;
  }
  return [1, 2, 3, 4, 5, 6, 0].map((day) => ({
    day,
    label: WEEKDAY_NAMES[day],
    short: WEEKDAY_NAMES[day].slice(0, 3),
    games: totals[day].games,
    avgPlayers: totals[day].games ? totals[day].players / totals[day].games : 0,
  }));
}

// ---------------------------------------------------------------------------
// Trend over time
// ---------------------------------------------------------------------------

export type MonthTrend = {
  /** "YYYY-MM" */
  key: string;
  /** "Dec 26" */
  label: string;
  games: number;
  /** Average players per game that month; null when no game was played. */
  avgPlayers: number | null;
};

/**
 * One row per calendar month, oldest first, ending at the month of `todayKey`
 * and going back at most `maxMonths` (or to the first game, if sooner). Months
 * with no game are kept (games 0) so a quiet spell shows as a gap.
 */
export function monthlyTrend(
  games: NightPlayed[],
  todayKey: string,
  maxMonths = 12,
): MonthTrend[] {
  const sessions = toSessions(games);
  if (sessions.length === 0) return [];
  const [ty, tm] = todayKey.split("-").map(Number);
  const [fy, fm] = sessions[0].dateKey.split("-").map(Number);
  const monthsSinceFirst = (ty - fy) * 12 + (tm - fm);
  const span = Math.min(maxMonths - 1, Math.max(0, monthsSinceFirst));

  const rows: MonthTrend[] = [];
  const byKey = new Map<string, { games: number; players: number }>();
  for (let i = span; i >= 0; i--) {
    const idx = ty * 12 + (tm - 1) - i;
    const y = Math.floor(idx / 12);
    const m = (idx % 12) + 1;
    const key = `${y}-${String(m).padStart(2, "0")}`;
    byKey.set(key, { games: 0, players: 0 });
    rows.push({ key, label: `${MONTHS_SHORT[m - 1]} ${String(y).slice(2)}`, games: 0, avgPlayers: null });
  }
  for (const s of sessions) {
    const t = byKey.get(s.dateKey.slice(0, 7));
    if (!t) continue;
    t.games += 1;
    t.players += s.names.size;
  }
  for (const r of rows) {
    const t = byKey.get(r.key)!;
    r.games = t.games;
    r.avgPlayers = t.games ? t.players / t.games : null;
  }
  return rows;
}

/** Headline numbers for the top of the page. */
export function attendanceSummary(games: NightPlayed[]) {
  const sessions = toSessions(games);
  const total = sessions.reduce((n, s) => n + s.names.size, 0);
  return {
    games: sessions.length,
    avgPlayers: sessions.length ? total / sessions.length : 0,
  };
}

/** The day that brings the most people out. A day needs three nights to count, unless none has that many. */
export function bestTurnoutDay(days: readonly WeekdayTurnout[]): WeekdayTurnout | null {
  const played = days.filter((d) => d.games > 0);
  const regular = played.filter((d) => d.games >= 3);
  return (
    [...(regular.length > 0 ? regular : played)].sort((a, b) => b.avgPlayers - a.avgPlayers || b.games - a.games)[0] ?? null
  );
}
