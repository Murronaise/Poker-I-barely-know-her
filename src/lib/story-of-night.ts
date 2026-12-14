// Backlog item F9 (2nd sub-pick): "Story of the night" — up to three banter
// lines (first out, most rebuys, biggest comeback) derived from a finished
// game's rebuy/bust/undo event log (B10, src/lib/game-events-db.ts).
//
// Every line is independently optional: each `compute*` function returns
// `null` when its condition doesn't hold for this game (nobody busted,
// nobody rebought, no comeback clears the threshold) OR when there's no
// event log at all (empty `rows` — an older game saved before B10 shipped,
// or any environment where `game_events` hasn't been migrated in yet, in
// which case `fetchGameEventLog` already resolves to `[]`). Callers
// (GameHistoryDetails.tsx, the results poster route) render nothing for a
// line that comes back null — never a broken/empty placeholder — and the
// whole section when every line is null.
//
// IMPORTANT, read this before changing anything here: this feature needs
// B10's `game_events` table, whose migration
// (supabase/migrations/20261213_game_events.sql) is NOT YET APPLIED to the
// live Supabase project as of this writing. Until it's applied, every game's
// `eventLog` is `[]` in production, so none of these three lines show
// anywhere — not a bug, the honest current state. See docs/handoff/CURRENT.md.

import type { GameEventRow } from "./game-events-db";

const EPS = 0.005;

// ---------------------------------------------------------------------------
// Shared: undo correction
// ---------------------------------------------------------------------------

/**
 * `rows` with any event that was later undone removed, and the `undo` rows
 * themselves dropped too (they're corrections, not events in their own
 * right). A host who busts someone by mistake and immediately undoes it
 * shouldn't make that player "first out"; a rebuy typed in error and undone
 * shouldn't count toward "most rebuys" or toward anyone's invested total for
 * "biggest comeback".
 */
function effectiveRows(rows: GameEventRow[]): GameEventRow[] {
  const revertedIds = new Set(
    rows
      .filter((r) => r.event_type === "undo" && r.reverts_event_id != null)
      .map((r) => r.reverts_event_id as number),
  );
  return rows.filter((r) => r.event_type !== "undo" && !revertedIds.has(r.id));
}

function minutesBetween(startIso: string, laterIso: string): number {
  const ms = new Date(laterIso).getTime() - new Date(startIso).getTime();
  return Math.max(0, Math.round(ms / 60_000));
}

// ---------------------------------------------------------------------------
// First out
// ---------------------------------------------------------------------------

export type FirstOutLine = {
  player: string;
  /** Minutes from the session's "start" event to this bust. */
  minutesIn: number;
};

/**
 * The first player busted out, and how many minutes into the game it
 * happened. `null` when there's no event log, no "start" marker to measure
 * from, or nobody busted before cash-out (everyone cashed out clean).
 */
export function computeFirstOut(rows: GameEventRow[]): FirstOutLine | null {
  const effective = effectiveRows(rows);
  const start = effective.find((r) => r.event_type === "start");
  if (!start) return null;
  const busts = effective
    .filter((r) => r.event_type === "bust" && r.player_name)
    .sort((a, b) => a.occurred_at.localeCompare(b.occurred_at));
  const first = busts[0];
  if (!first) return null;
  return { player: first.player_name as string, minutesIn: minutesBetween(start.occurred_at, first.occurred_at) };
}

// ---------------------------------------------------------------------------
// Most rebuys
// ---------------------------------------------------------------------------

export type MostRebuysLine = {
  player: string;
  rebuys: number;
  totalPence: number;
};

/**
 * Whoever rebought the most times this game, straight from the event log —
 * a real count, not the buy-in-total estimate `src/lib/awards.ts` uses for
 * its year-long "Rebuy Royalty" award (see that file's own comment, and this
 * module's header comment, for why that estimate is left alone). Ties go to
 * the bigger total topped up, then name A-Z. `null` when nobody rebought (or
 * there's no event log at all).
 */
export function computeMostRebuys(rows: GameEventRow[]): MostRebuysLine | null {
  const effective = effectiveRows(rows);
  type Agg = { name: string; count: number; totalPence: number };
  const byPlayer = new Map<string, Agg>();
  for (const r of effective) {
    if (r.event_type !== "rebuy" || !r.player_name) continue;
    const key = r.player_name.toLowerCase();
    let agg = byPlayer.get(key);
    if (!agg) {
      agg = { name: r.player_name, count: 0, totalPence: 0 };
      byPlayer.set(key, agg);
    }
    agg.count += 1;
    agg.totalPence += r.amount_pence ?? 0;
  }
  let best: Agg | null = null;
  for (const agg of byPlayer.values()) {
    if (
      !best ||
      agg.count > best.count ||
      (agg.count === best.count && agg.totalPence > best.totalPence) ||
      (agg.count === best.count && agg.totalPence === best.totalPence && agg.name.localeCompare(best.name) < 0)
    ) {
      best = agg;
    }
  }
  if (!best || best.count === 0) return null;
  return { player: best.name, rebuys: best.count, totalPence: best.totalPence };
}

// ---------------------------------------------------------------------------
// Biggest comeback
// ---------------------------------------------------------------------------

/**
 * A player counts as "meaningfully" down before their comeback can count —
 * otherwise a player who dipped 50p below zero for one buy-in cycle would
 * read as a dramatic turnaround. £5.
 */
export const COMEBACK_THRESHOLD_PENCE = 500;

export type BiggestComebackLine = {
  player: string;
  /** How far down they got, in pence (negative). */
  lowPence: number;
  /** Their actual final net for the game, in pence (positive — see below). */
  finalPence: number;
  /** Minutes from the session start to the low point (their last buy-in/rebuy before recovering). */
  minutesIn: number | null;
};

/**
 * "Biggest comeback" definition, and why: the event log records money going
 * IN (buy-ins, rebuys) with timestamps, but never records a live chip stack
 * or a running "what you'd get back if you cashed out now" — that would need
 * continuous chip-count telemetry this app doesn't have. So a player's
 * running position during the night is defined here as the negative of their
 * cumulative buy-ins/rebuys so far: until they actually cash out, every pound
 * put in and not yet recovered counts against them. Under that definition
 * the "low" point is always right after their LAST buy-in/rebuy of the night
 * (cumulative invested money only goes up), so `lowPence` is simply
 * `-(total invested)` and its moment is that last event's timestamp. The
 * final point is their real result for the game (cashOut − buyIn, passed in
 * by the caller from the actual saved totals — the event log has no
 * "cash out" event at all, so this can't come from the log). The "comeback"
 * is the swing from that low to the final net, and only counts when the low
 * clears `COMEBACK_THRESHOLD_PENCE` and the final net is positive.
 *
 * This is a simple, honest approximation, not a true "down then up during
 * play" signal (it can't tell apart a player who lost early and clawed back
 * from one who won early, lost it, and won again) — the best this data
 * supports. Ties: bigger swing wins, then bigger final net, then name A-Z.
 *
 * `finalNetPenceByPlayer` is keyed by lower-cased player name.
 */
export function computeBiggestComeback(
  rows: GameEventRow[],
  finalNetPenceByPlayer: ReadonlyMap<string, number>,
): BiggestComebackLine | null {
  const effective = effectiveRows(rows);
  const start = effective.find((r) => r.event_type === "start");

  type Agg = { name: string; investedPence: number; lastTs: string | null };
  const byPlayer = new Map<string, Agg>();
  for (const r of effective) {
    if (r.event_type !== "buyin" && r.event_type !== "join" && r.event_type !== "rebuy") continue;
    if (!r.player_name || !r.amount_pence) continue;
    const key = r.player_name.toLowerCase();
    let agg = byPlayer.get(key);
    if (!agg) {
      agg = { name: r.player_name, investedPence: 0, lastTs: null };
      byPlayer.set(key, agg);
    }
    agg.investedPence += r.amount_pence;
    agg.lastTs = r.occurred_at;
  }

  type Candidate = BiggestComebackLine & { swing: number };
  let best: Candidate | null = null;
  for (const [key, agg] of byPlayer) {
    const finalPence = finalNetPenceByPlayer.get(key);
    if (finalPence === undefined || finalPence <= EPS * 100) continue;
    const lowPence = -agg.investedPence;
    if (lowPence > -COMEBACK_THRESHOLD_PENCE) continue; // never meaningfully down
    const swing = finalPence - lowPence;
    const minutesIn = start && agg.lastTs ? minutesBetween(start.occurred_at, agg.lastTs) : null;
    const candidate: Candidate = { player: agg.name, lowPence, finalPence, minutesIn, swing };
    if (
      !best ||
      swing > best.swing ||
      (swing === best.swing && finalPence > best.finalPence) ||
      (swing === best.swing && finalPence === best.finalPence && agg.name.localeCompare(best.player) < 0)
    ) {
      best = candidate;
    }
  }
  if (!best) return null;
  const { swing: _swing, ...line } = best;
  return line;
}

// ---------------------------------------------------------------------------
// All three together
// ---------------------------------------------------------------------------

export type StoryOfTheNight = {
  firstOut: FirstOutLine | null;
  mostRebuys: MostRebuysLine | null;
  biggestComeback: BiggestComebackLine | null;
};

/** `true` when at least one line has something to show. */
export function hasStory(story: StoryOfTheNight): boolean {
  return !!(story.firstOut || story.mostRebuys || story.biggestComeback);
}

export function computeStoryOfTheNight(
  rows: GameEventRow[],
  finalNetPenceByPlayer: ReadonlyMap<string, number>,
): StoryOfTheNight {
  return {
    firstOut: computeFirstOut(rows),
    mostRebuys: computeMostRebuys(rows),
    biggestComeback: computeBiggestComeback(rows, finalNetPenceByPlayer),
  };
}
