// Backlog item R2: a rough "chip stack over time" line per player for a
// finished game, derived entirely from the B10 event log (game_events,
// src/lib/game-events-db.ts) plus each player's final cash-out.
//
// What this is, honestly: the log records money going IN (buy-ins, rebuys,
// corrections) and who busted, but not how chips swing during play. So a
// player's line is the money they have on the table: it steps up on every
// buy-in/rebuy, drops to £0 on a bust, stays flat in between, and on the
// far right jumps to what they actually cashed out with. It shows who was
// in, who rebought, who went out when, and how it all ended, not every hand.
//
// Returns `null` (the card then doesn't render) when there's no log, fewer
// than two players with money events, or nothing happened beyond everyone
// buying in once and cashing out (no rebuy, bust or correction): a flat chart
// tells the player nothing the standings table doesn't.

import type { GameEventRow } from "./game-events-db";

export type StackPoint = {
  /** Minutes since the session started. */
  minutes: number;
  /** Money on the table, in pounds. */
  value: number;
};

export type StackSeries = {
  name: string;
  /** Step-shaped: a change at one moment is two points at the same time. */
  points: StackPoint[];
  /** Highest amount on the table at any time (pounds). */
  peak: number;
  /** What they cashed out with at the end (pounds). */
  final: number;
  /** Net result for the night in pounds (cash-out minus everything put in). */
  net: number;
  /** The minute they busted for good, or null if they were still in at the end. */
  bustedAtMinutes: number | null;
};

export type StackTimeline = {
  series: StackSeries[];
  /** Right edge of the chart, in minutes since the session started. */
  endMinutes: number;
};

const MONEY_EVENTS = new Set(["buyin", "join", "rebuy", "bust", "undo"]);

export function computeStackTimeline(
  rows: GameEventRow[],
  /** Lower-cased player name -> final cash-out in pence (from the saved game). */
  cashOutPenceByPlayer: Map<string, number>,
): StackTimeline | null {
  if (rows.length === 0) return null;

  // A bust that was later "un-busted" never happened as far as the chart goes.
  const revertedBustIds = new Set<number>();
  const byId = new Map(rows.map((r) => [r.id, r]));
  for (const r of rows) {
    if (r.event_type === "undo" && r.amount_pence == null && r.reverts_event_id != null) {
      if (byId.get(r.reverts_event_id)?.event_type === "bust") revertedBustIds.add(r.reverts_event_id);
    }
  }

  const sorted = [...rows].sort(
    (a, b) => a.occurred_at.localeCompare(b.occurred_at) || a.id - b.id,
  );
  const startRow = sorted.find((r) => r.event_type === "start") ?? sorted[0];
  const startMs = new Date(startRow.occurred_at).getTime();
  if (!Number.isFinite(startMs)) return null;
  const minutesOf = (iso: string) => Math.max(0, (new Date(iso).getTime() - startMs) / 60_000);

  type Work = { name: string; held: number; points: StackPoint[]; peak: number; bustedAt: number | null; putIn: number; interesting: boolean };
  const byPlayer = new Map<string, Work>();
  let lastMinutes = 0;

  for (const r of sorted) {
    if (!MONEY_EVENTS.has(r.event_type) || !r.player_name) continue;
    if (r.event_type === "bust" && revertedBustIds.has(r.id)) continue;
    const key = r.player_name.toLowerCase();
    let w = byPlayer.get(key);
    const t = minutesOf(r.occurred_at);

    const pence = r.amount_pence ?? 0;
    let next: number | null = null;
    if (r.event_type === "bust") next = 0;
    else if (r.event_type === "undo") {
      // A correction carries the signed change (e.g. -2500 for a removed
      // rebuy). An un-bust has no amount and was filtered out above.
      if (r.amount_pence == null) continue;
      next = Math.max(0, (w?.held ?? 0) + pence / 100);
    } else {
      // buyin / join / rebuy add to the stack (a join with no money adds £0).
      if (r.event_type === "join" && pence <= 0) continue;
      next = (w?.held ?? 0) + pence / 100;
    }

    if (!w) {
      w = { name: r.player_name, held: 0, points: [], peak: 0, bustedAt: null, putIn: 0, interesting: false };
      byPlayer.set(key, w);
      w.points.push({ minutes: t, value: next });
    } else {
      if (Math.abs(next - w.held) < 0.005) continue;
      w.points.push({ minutes: t, value: w.held }, { minutes: t, value: next });
    }
    if (r.event_type === "rebuy" || r.event_type === "bust" || r.event_type === "undo") w.interesting = true;
    if (r.event_type === "bust") w.bustedAt = t;
    else if (next > 0) w.bustedAt = null; // came back in after busting
    if (r.event_type !== "bust") w.putIn += pence / 100;
    w.held = next;
    w.peak = Math.max(w.peak, next);
    lastMinutes = Math.max(lastMinutes, t);
  }

  const players = [...byPlayer.values()].filter((w) => w.points.length > 0);
  if (players.length < 2 || !players.some((w) => w.interesting)) return null;

  // A little room on the right so the final cash-out jump is visible.
  const endMinutes = Math.ceil(lastMinutes + Math.max(5, lastMinutes * 0.08));

  const series: StackSeries[] = players.map((w) => {
    const cashOutPence = cashOutPenceByPlayer.get(w.name.toLowerCase());
    const final = cashOutPence === undefined ? w.held : cashOutPence / 100;
    const points = [...w.points, { minutes: endMinutes, value: w.held }, { minutes: endMinutes, value: final }];
    return {
      name: w.name,
      points,
      peak: Math.max(w.peak, final),
      final,
      net: Math.round((final - w.putIn) * 100) / 100,
      bustedAtMinutes: w.bustedAt,
    };
  });
  // Biggest finish first, so the legend reads like the standings.
  series.sort((a, b) => b.net - a.net || a.name.localeCompare(b.name));
  return { series, endMinutes };
}
