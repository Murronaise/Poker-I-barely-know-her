// Which nights a page is showing: all of them, one year, or the last three months.

import { gameDateKey } from "./format";
import type { HistoricalGame } from "./historical-games";

/** "all", "3m", or a year such as "2026". */
export type Span = string;

const dayOf = (g: HistoricalGame) => gameDateKey(g.date);

/** The day three months ago, as "2026-10-01". */
function threeMonthsAgo(now: Date): string {
  const d = new Date(now);
  const day = d.getDate();
  d.setMonth(d.getMonth() - 3);
  // 31 May has no 31 February to go back to.
  if (d.getDate() !== day) d.setDate(0);
  return gameDateKey(d);
}

export function gamesIn(games: HistoricalGame[], span: Span, now: Date): HistoricalGame[] {
  if (span === "all") return games;
  if (span === "3m") {
    const from = threeMonthsAgo(now);
    return games.filter((g) => dayOf(g) >= from);
  }
  return games.filter((g) => dayOf(g).startsWith(span));
}

/** The choices worth giving: nothing that's empty, and nothing that's the same as all of them. */
export function spansOf(games: HistoricalGame[], now: Date): { key: Span; label: string }[] {
  const years = [...new Set(games.map((g) => dayOf(g).slice(0, 4)).filter(Boolean))].sort().reverse();
  const choices = [...years.map((y) => ({ key: y, label: y })), { key: "3m", label: "3 months" }];
  const real = choices.filter((c) => {
    const n = gamesIn(games, c.key, now).length;
    return n > 0 && n < games.length;
  });
  return real.length ? [{ key: "all", label: "All time" }, ...real] : [];
}
