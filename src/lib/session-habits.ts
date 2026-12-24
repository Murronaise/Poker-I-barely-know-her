import { formatDuration, gameDateKey, parseDurationMinutes, parseGameDate } from "@/lib/format";

const WEEKDAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

/** Mean length of the nights whose length was recorded, or null if none were. */
export function averageDuration(games: { duration: string }[]): string | null {
  const minutes = games
    .map((g) => parseDurationMinutes(g.duration))
    .filter((m): m is number => m !== null && m > 0);
  if (minutes.length === 0) return null;
  return formatDuration(minutes.reduce((sum, m) => sum + m, 0) / minutes.length);
}

/** The year of the first night played, or null if there are none. */
export function firstYear(games: { date: string }[]): number | null {
  const years = games.map((g) => parseGameDate(g.date)?.year).filter((y): y is number => y !== undefined);
  return years.length === 0 ? null : Math.min(...years);
}

/** Money and points nights together, newest first. `pointsDates` are "2026-12-05". */
export function everyNight(games: { date: string }[], pointsDates: string[]): { date: string }[] {
  if (pointsDates.length === 0) return games;
  return [...games, ...pointsDates.map((date) => ({ date }))].sort((a, b) =>
    gameDateKey(b.date).localeCompare(gameDateKey(a.date)),
  );
}

/** How many nights fell on each day, Monday first. */
export function nightsByWeekday(games: { date: string }[]): number[] {
  const nights = [0, 0, 0, 0, 0, 0, 0];
  for (const game of games) {
    const d = parseGameDate(game.date);
    if (d) nights[(new Date(Date.UTC(d.year, d.month - 1, d.day)).getUTCDay() + 6) % 7]++;
  }
  return nights;
}

/** Where a day's name comes in a week that starts on Monday. */
export const weekdayIndex = (day: string) => (WEEKDAYS.indexOf(day) + 6) % 7;

/**
 * The weekday played most often, with how many nights fell on it. A tie goes
 * to the day played most recently, so `games` must be newest first.
 */
export function busiestWeekday(games: { date: string }[]): { day: string; nights: number } | null {
  const counts = new Map<number, number>();
  for (const game of games) {
    const d = parseGameDate(game.date);
    if (!d) continue;
    const weekday = new Date(Date.UTC(d.year, d.month - 1, d.day)).getUTCDay();
    counts.set(weekday, (counts.get(weekday) ?? 0) + 1);
  }
  let best: { day: string; nights: number } | null = null;
  for (const [weekday, nights] of counts) {
    if (!best || nights > best.nights) best = { day: WEEKDAYS[weekday], nights };
  }
  return best;
}
