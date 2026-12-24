// Backlog B5 (docs/site-review-2026-12.md), second half: when two phones have
// different versions of one live table, say who's different and how, so the
// choice isn't a guess. Pure and unit-testable; the pop-up is ClashSheet.tsx.

import type { LiveGameSnapshot } from "./live-game-store";
import { formatMoney } from "./money";

export type LiveGameDiffLine = { player: string; here: string; there: string; photo?: string };

type Player = LiveGameSnapshot["players"][number];

/** "£50 in, £4 food, out with £80". Food only when that's what's different. */
function say(p: Player | undefined, food: boolean): string {
  if (!p) return "Not playing";
  const money = (v: number) => formatMoney(v, { short: true });
  const parts = [`${money(p.buyIn)} in`];
  if (food) parts.push(`${money(p.foodSpend)} food`);
  if (p.cashOut !== null) parts.push(p.cashOut === 0 ? "bust" : `out with ${money(p.cashOut)}`);
  return parts.join(", ");
}

/**
 * Everyone whose money isn't the same on this phone and the other one. Names
 * match whatever the capitals, like the rest of the live table.
 */
export function summarizeLiveGameDiff(local: LiveGameSnapshot, remote: LiveGameSnapshot): LiveGameDiffLine[] {
  const byName = (list: Player[]) => new Map(list.map((p) => [p.name.toLowerCase(), p] as const));
  const here = byName(local.players);
  const there = byName(remote.players);
  const lines: LiveGameDiffLine[] = [];
  for (const key of new Set([...here.keys(), ...there.keys()])) {
    const a = here.get(key);
    const b = there.get(key);
    const food = !!a && !!b && a.foodSpend !== b.foodSpend;
    if (a && b && !food && a.buyIn === b.buyIn && a.cashOut === b.cashOut) continue;
    lines.push({ player: (a ?? b)!.name, here: say(a, food), there: say(b, food), photo: a?.avatar_url ?? b?.avatar_url });
  }
  return lines;
}
