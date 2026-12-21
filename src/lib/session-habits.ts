import { formatDuration, parseDurationMinutes, parseGameDate } from "@/lib/format";

const WEEKDAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

/** Mean length of the nights whose length was recorded, or null if none were. */
export function averageDuration(games: { duration: string }[]): string | null {
  const minutes = games
    .map((g) => parseDurationMinutes(g.duration))
    .filter((m): m is number => m !== null && m > 0);
  if (minutes.length === 0) return null;
  return formatDuration(minutes.reduce((sum, m) => sum + m, 0) / minutes.length);
}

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
