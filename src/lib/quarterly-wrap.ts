// Pure logic for backlog F10's quarterly "Season Wrap" alert: which finished
// quarter (if any) deserves a wrap today, and the push copy for it.
//
// Deliberately pure and DB-free — everything that actually touches Supabase
// or sends a push lives in the cron route (src/app/api/cron/quarterly-wrap)
// and the Home banner (QuarterWrapBanner.tsx), which call these. That split
// is what makes "who gets selected, what the message says, idempotency"
// unit-testable without ever risking a real send (see awards.test.ts /
// rsvp-reminders.ts for the same pattern elsewhere in this codebase).

import { type HistoricalGame } from "./historical-games";
import { gameDateKey } from "./format";
import type { QuarterAwardsNight } from "./awards";
import { isSeasonFinished, listSeasons, parseSeasonId, type Season } from "./seasons";

/**
 * How many days into a new quarter the daily cron still looks for a wrap to
 * send. Quarter boundaries are fixed calendar dates (1 Jan/Apr/Jul/Oct), so a
 * few days of slack means a missed exact-boundary run (a bad deploy, a
 * platform hiccup) still gets caught the next morning. The idempotency key
 * (`quarterly-wrap:<season id>`, see the cron route) means firing on more
 * than one day in this window still only ever sends once.
 */
export const WRAP_SEND_WINDOW_DAYS = 5;

/**
 * How many days after a quarter ends the Home banner keeps surfacing it
 * (until opened — see `src/lib/wrap-opened.ts`). Longer than the cron's own
 * send window on purpose: a player who doesn't open the app for a couple of
 * weeks should still see last quarter's wrap waiting for them, not just the
 * handful of days right after the push went out.
 */
export const WRAP_BANNER_WINDOW_DAYS = 45;

function daysBetweenIso(earlierIso: string, laterIso: string): number {
  const a = Date.parse(`${earlierIso}T00:00:00Z`);
  const b = Date.parse(`${laterIso}T00:00:00Z`);
  if (!Number.isFinite(a) || !Number.isFinite(b)) return Infinity;
  return Math.round((b - a) / 86_400_000);
}

/**
 * The just-finished quarter whose wrap should be considered today, or null
 * on a day that isn't shortly after a quarter boundary. Date-only: needs no
 * game data, since the calendar boundary is fixed regardless of what was
 * played. Callers still get `null` back from a quarter with no qualifying
 * award (see `buildWrapPush`), so an empty quarter never actually sends.
 */
export function quarterToWrapToday(now: Date): Season | null {
  const today = gameDateKey(now);
  if (!today) return null;
  const [yStr, mStr, dStr] = today.split("-");
  const year = Number(yStr);
  const month = Number(mStr);
  const day = Number(dStr);
  if (!Number.isFinite(year) || !Number.isFinite(month) || !Number.isFinite(day)) return null;
  if (![1, 4, 7, 10].includes(month) || day > WRAP_SEND_WINDOW_DAYS) return null;

  // The quarter that just ended: the three months right before this one.
  const prevMonth = month === 1 ? 12 : month - 1; // 12, 3, 6 or 9
  const endYear = month === 1 ? year - 1 : year;
  const endQuarter = (Math.floor((prevMonth - 1) / 3) + 1) as 1 | 2 | 3 | 4;
  const season = parseSeasonId(`${endYear}-Q${endQuarter}`);
  if (!season) return null;
  // Belt and braces: only ever wrap a season that's actually over.
  return isSeasonFinished(season, now) ? season : null;
}

export type WrapPush = { title: string; body: string; webUrl: string };

/**
 * The push copy for a finished quarter's wrap, or null when nobody
 * qualifies for the headline Quarter Champion award (an all-break-even
 * quarter, or too few nights for anyone to be eligible) — a wrap with no
 * winner to announce isn't worth a notification.
 */
export function buildWrapPush(season: Season, wrap: QuarterAwardsNight): WrapPush | null {
  const champion = wrap.awards[0];
  if (!champion || champion.id !== "quarter-champion") return null;
  return {
    title: `${season.label} is in the books`,
    body: `${champion.player} won the season with ${champion.stat}. Tap to see who else picked up a trophy.`,
    webUrl: `/recap/${season.year}/q${season.quarter}#awards`,
  };
}

/**
 * The most recently finished quarter that still deserves a Home banner:
 * the newest quarter (among ones with at least one game — same gate
 * `listSeasons` already applies) that has both finished and fallen within
 * `WRAP_BANNER_WINDOW_DAYS` of today. Pure and DB-free: `games` is the same
 * effective games list every other derived-from-games view already uses.
 */
export function mostRecentFinishedQuarter(games: HistoricalGame[], now: Date): Season | null {
  const today = gameDateKey(now);
  if (!today) return null;
  const candidates = listSeasons(games)
    .filter((s) => s.kind === "quarter" && isSeasonFinished(s, now))
    .filter((s) => daysBetweenIso(s.end, today) <= WRAP_BANNER_WINDOW_DAYS)
    .sort((a, b) => (a.end < b.end ? 1 : a.end > b.end ? -1 : 0));
  return candidates[0] ?? null;
}
