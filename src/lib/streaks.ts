// Attendance streak for the profile page (roadmap R3). Worked out from the
// game history the app already has — no new tables. The win streak reuses
// the profile's existing current-streak calculation (see win-rule.ts for what
// counts as a win), so this file only covers attendance.

import { gameDateKey } from "./format";
import type { HistoricalGame } from "./historical-games";

/**
 * Longest gap (in days) between two recorded game nights that we still treat
 * as one unbroken run. Earlier games were dropped from the records in places,
 * so a long empty stretch in the data could hide nights the player actually
 * attended or missed. Past this gap the run stops rather than guessing.
 */
export const ATTENDANCE_MAX_GAP_DAYS = 90;

/** Fewest game nights in a row before an attendance streak is worth showing. */
export const ATTENDANCE_MIN_NIGHTS = 3;

/** Fewest whole weeks the run has to span before it is worth showing. */
export const ATTENDANCE_MIN_WEEKS = 4;

export type AttendanceStreak = {
  /** Game nights in a row the player sat in on, most recent first. */
  nights: number;
  /**
   * Whole weeks from the first night in the run to the latest game night in
   * the records. The player has not missed a night inside that span.
   */
  weeks: number;
};

/** Whole days from one "YYYY-MM-DD" key to another (b - a). */
function daysBetween(aKey: string, bKey: string): number {
  const [ay, am, ad] = aKey.split("-").map(Number);
  const [by, bm, bd] = bKey.split("-").map(Number);
  return Math.round((Date.UTC(by, bm - 1, bd) - Date.UTC(ay, am - 1, ad)) / 86_400_000);
}

/**
 * How many game nights in a row `playerName` has sat in on, counting back from
 * the most recent game night in `games`.
 *
 * - A game night is a calendar day with at least one game. If several games
 *   were played on the same day, the player counts as there if they sat in
 *   any of them.
 * - The run must include the latest game night. If the player missed that
 *   one, there is no streak.
 * - The run stops at the first night they missed, or at a gap of more than
 *   ATTENDANCE_MAX_GAP_DAYS between recorded nights.
 * - Nights before the player's first game are never counted as missed, so a
 *   run that reaches back to their first game is "since they started".
 *
 * Returns null when there is no run worth showing (below ATTENDANCE_MIN_NIGHTS
 * or ATTENDANCE_MIN_WEEKS). Pure: callers pass games with name merges applied.
 */
export function attendanceStreak(games: readonly HistoricalGame[], playerName: string): AttendanceStreak | null {
  const me = playerName.trim().toLowerCase();

  // "YYYY-MM-DD" -> did the player sit in on that night?
  const attended = new Map<string, boolean>();
  for (const g of games) {
    const dateKey = gameDateKey(g.playedAt ?? g.date);
    if (!dateKey) continue;
    const here = g.players.some((p) => p.name.trim().toLowerCase() === me);
    attended.set(dateKey, (attended.get(dateKey) ?? false) || here);
  }

  const nightKeys = [...attended.keys()].sort();
  const latest = nightKeys.length - 1;
  if (latest < 0 || !attended.get(nightKeys[latest])) return null;

  let nights = 0;
  let startKey = nightKeys[latest];
  for (let i = latest; i >= 0; i--) {
    const key = nightKeys[i];
    if (i < latest && daysBetween(key, nightKeys[i + 1]) > ATTENDANCE_MAX_GAP_DAYS) break;
    if (!attended.get(key)) break;
    nights += 1;
    startKey = key;
  }

  const weeks = Math.floor(daysBetween(startKey, nightKeys[latest]) / 7);
  if (nights < ATTENDANCE_MIN_NIGHTS || weeks < ATTENDANCE_MIN_WEEKS) return null;
  return { nights, weeks };
}
