// The sums behind Home's screen and chip stacks. In whole pence, so a year of 10p wins can't drift.

import { gameDateKey, parseDurationMinutes } from "@/lib/format";
import type { HistoricalGame } from "@/lib/historical-games";

const pence = (pounds: number) => Math.round(pounds * 100);
// The same person, however their name was typed that night.
const same = (name: string) => name.trim().toLowerCase();
const netOf = (g: HistoricalGame, name: string) => {
  const p = g.players.find((x) => same(x.name) === same(name));
  return p ? pence(p.cashOut) - pence(p.buyIn) : null;
};

export type YearOnHome = {
  year: number | null;
  /** That year's nights, oldest first. */
  nights: HistoricalGame[];
  /** Everyone who played, most profit first. `after[k]` is where they stood once k nights were done, in pence. */
  table: { name: string; net: number; after: number[] }[];
};

/** This year, or the last one with a night in it: in January there'd be nothing to see. */
export function yearOnHome(games: HistoricalGame[], now: Date): YearOnHome {
  const dated = games.map((g) => ({ g, key: gameDateKey(g.date) })).filter((x) => x.key && Number(x.key.slice(0, 4)) <= now.getFullYear());
  if (!dated.length) return { year: null, nights: [], table: [] };
  const year = Math.max(...dated.map((x) => Number(x.key.slice(0, 4))));
  const nights = dated
    .filter((x) => x.key.startsWith(String(year)))
    .sort((a, b) => a.key.localeCompare(b.key))
    .map((x) => x.g);
  const names = [...new Map(nights.flatMap((g) => g.players.map((p) => [same(p.name), p.name]))).values()];
  const table = names
    .map((name) => {
      const after = [0];
      for (const g of nights) after.push(after[after.length - 1] + (netOf(g, name) ?? 0));
      return { name, net: after[after.length - 1], after };
    })
    .sort((a, b) => b.net - a.net || a.name.localeCompare(b.name));
  return { year, nights, table };
}

/** One player's running total after each night they played, in pence, oldest first, starting from nothing. */
export function runningTotal(nights: HistoricalGame[], name: string): number[] {
  const line = [0];
  for (const g of nights) {
    const net = netOf(g, name);
    if (net !== null) line.push(line[line.length - 1] + net);
  }
  return line;
}

export const potsOf = (games: HistoricalGame[]) => games.reduce((a, g) => a + pence(g.totalPot), 0);
export const biggestPot = (games: HistoricalGame[]) => Math.max(0, ...games.map((g) => pence(g.totalPot)));
export const hoursOf = (games: HistoricalGame[]) => Math.round(games.reduce((a, g) => a + (parseDurationMinutes(g.duration) ?? 0), 0) / 60);

/** Who's in front after `k` nights, and by how much. */
export function leadAfter(table: YearOnHome["table"], k: number): string {
  const [first, second] = table.map((p) => ({ name: p.name, v: p.after[k] })).sort((a, b) => b.v - a.v);
  if (!first) return "";
  if (!second) return `${first.name} leads`;
  return first.v === second.v ? `${first.name} and ${second.name} are level` : `${first.name} leads by `;
}
export function leadGap(table: YearOnHome["table"], k: number): number {
  const v = table.map((p) => p.after[k]).sort((a, b) => b - a);
  return v.length > 1 ? v[0] - v[1] : 0;
}
