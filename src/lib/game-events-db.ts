// Backlog item B10: keep the rebuy/bust log after a game, instead of
// throwing it away on save.
//
// Persists the live `GameEvent[]` log (src/app/games/[id]/_live/types.ts)
// into `game_events` (see supabase/migrations/20261213_game_events.sql —
// STATUS: NOT YET APPLIED, same pattern as F5's cron_runs). Until that
// migration is applied in a given environment the table doesn't exist, so
// both the write and the read here must never throw: saving this log is a
// nice-to-have and must never block or mask a failure in the real,
// money-critical game save it runs after, and reading it must never break
// the history page for an older game that has no log at all.

import type { SupabaseClient } from "@supabase/supabase-js";
import { nightHandWords, savedNightHand } from "@/lib/hand-of-the-night";

const TABLE = "game_events";

/**
 * The subset of a live GameEvent this table needs to write one row —
 * defined structurally rather than imported from the live route's
 * `_live/types.ts` (a route-private folder, by Next.js's underscore
 * convention, not meant to be reached into from `lib`). A real `GameEvent[]`
 * array satisfies this shape already.
 */
export type GameEventWrite = {
  id: number;
  type: string;
  player?: string;
  amount?: number;
  /** On an "undo" event that corrects another: that event's (live, in-game) id. */
  reverts?: number;
  delta?: number;
  label: string;
  ts: Date;
};

/** One row as read back for the history page. */
export type GameEventRow = {
  id: number;
  event_type: string;
  player_name: string | null;
  amount_pence: number | null;
  reverts_event_id: number | null;
  delta_pence: number | null;
  label: string;
  occurred_at: string;
};

const toPence = (n: number | undefined): number | null =>
  n === undefined || !Number.isFinite(n) ? null : Math.round(n * 100);

/**
 * Save one finished game's event log, best-effort. Inserts rows one at a
 * time, oldest first (the live table keeps its log newest first), so that by
 * the time an "undo" event is reached the row it points at already has a real
 * database id to link `reverts_event_id` to. A handful of sequential inserts is fine here: this
 * runs once per finished game, after the money-critical save has already
 * succeeded, never blocking anything the player is waiting on.
 *
 * Ending a game, going Back to Table and ending it again calls this twice with
 * the same events: ones already stored are matched up and skipped, so history
 * never lists a rebuy twice.
 *
 * Never throws. Logs and stops on the first failure (most likely because
 * the migration hasn't been applied yet, so the table doesn't exist) —
 * whatever rows already made it in are left as a partial log rather than
 * retried, since this is bookkeeping, not the money record.
 */
export async function saveGameEventLog(
  client: SupabaseClient,
  gameId: string,
  events: GameEventWrite[],
): Promise<void> {
  if (events.length === 0) return;
  try {
    const idMap = new Map<number, number>(); // live GameEvent.id -> db row id
    const { data: stored, error: storedErr } = await client
      .from(TABLE)
      .select("id, event_type, player_name, label, occurred_at")
      .eq("game_id", gameId);
    if (storedErr) {
      console.error(`[game-events] reading log for game ${gameId} failed (migration applied?):`, storedErr.message);
      return;
    }
    const keyOf = (type: string, player: string | null, label: string, ms: number) =>
      JSON.stringify([type, player, label, ms]);
    const already = new Map<string, number>();
    for (const r of (stored ?? []) as Pick<GameEventRow, "id" | "event_type" | "player_name" | "label" | "occurred_at">[]) {
      already.set(keyOf(r.event_type, r.player_name, r.label, Date.parse(r.occurred_at)), r.id);
    }
    for (const ev of [...events].sort((a, b) => a.id - b.id)) {
      const existingId = already.get(keyOf(ev.type, ev.player ?? null, ev.label, ev.ts.getTime()));
      if (existingId !== undefined) {
        idMap.set(ev.id, existingId);
        continue;
      }
      const payload = {
        game_id: gameId,
        event_type: ev.type,
        player_name: ev.player ?? null,
        amount_pence: toPence(ev.amount),
        reverts_event_id: ev.reverts !== undefined ? idMap.get(ev.reverts) ?? null : null,
        delta_pence: toPence(ev.delta),
        label: ev.label,
        occurred_at: ev.ts.toISOString(),
      };
      const { data, error } = await client
        .from(TABLE)
        .insert(payload)
        .select("id")
        .single();
      if (error || !data) {
        console.error(
          `[game-events] saving log for game ${gameId} failed (migration applied?):`,
          error?.message ?? "no row returned",
        );
        return;
      }
      idMap.set(ev.id, (data as { id: number }).id);
    }
  } catch (err) {
    console.error(`[game-events] saving log for game ${gameId} failed:`, err instanceof Error ? err.message : err);
  }
}

/**
 * Read back a finished game's event log, oldest first. Resolves to `[]`
 * when the table doesn't exist yet, the query errors, or there's simply no
 * log for this game (an older game saved before this shipped) — the caller
 * treats all three the same way: don't show the card.
 */
export async function fetchGameEventLog(
  client: SupabaseClient,
  gameId: string,
): Promise<GameEventRow[]> {
  try {
    const { data, error } = await client
      .from(TABLE)
      .select("id, event_type, player_name, amount_pence, reverts_event_id, delta_pence, label, occurred_at")
      .eq("game_id", gameId)
      .order("occurred_at", { ascending: true });
    if (error || !data) return [];
    return data as GameEventRow[];
  } catch {
    return [];
  }
}

export type GameEventDescription = {
  /** Bolded lead-in, e.g. "Kai" or "Toby's". */
  boldText: string;
  /** Plain text straight after the bold part, e.g. " bought in". */
  suffix: string;
  /** Undo rows render dimmed + italic, with no amount, per the mockup. */
  dimmed: boolean;
  amountPence: number | null;
  amountColor: "green" | "red" | null;
  signPrefix: "" | "+";
};

const originalNoun = (eventType: string): string => {
  switch (eventType) {
    case "bust":
      return "bust";
    case "rebuy":
      return "rebuy";
    case "buyin":
    case "join":
      return "buy-in";
    default:
      return "action";
  }
};

/**
 * Maps one row to what the read-only "Game log" card (GameLog.tsx, renamed
 * from "Rebuy & bust log" once it grew to cover chip exchanges too) shows,
 * or `null` when the row isn't part of that log (blind levels, seat draws,
 * the session start, or a bare "joined" with no money attached). `allRows`
 * should be every row for the same game, used to look up what an "undo" row
 * corrected.
 */
export function describeGameEventRow(
  row: GameEventRow,
  allRows: GameEventRow[],
): GameEventDescription | null {
  const name = row.player_name ?? "Someone";
  switch (row.event_type) {
    case "buyin":
      return {
        boldText: name,
        suffix: " bought in",
        dimmed: false,
        amountPence: row.amount_pence,
        amountColor: "green",
        signPrefix: "",
      };
    case "join":
      // A player joining mid-session without buying in yet isn't a rebuy or
      // a bust — nothing to show here.
      if (!row.amount_pence || row.amount_pence <= 0) return null;
      return {
        boldText: name,
        suffix: " bought in",
        dimmed: false,
        amountPence: row.amount_pence,
        amountColor: "green",
        signPrefix: "",
      };
    case "rebuy":
      return {
        boldText: name,
        suffix: " rebought",
        dimmed: false,
        amountPence: row.amount_pence,
        amountColor: "green",
        signPrefix: "+",
      };
    case "bust":
      // A bust always zeroes the cash-out; show a flat £0.00 regardless of
      // whatever (if anything) is stored in amount_pence for this row.
      return {
        boldText: name,
        suffix: " busted",
        dimmed: false,
        amountPence: 0,
        amountColor: "red",
        signPrefix: "",
      };
    case "undo": {
      const original = allRows.find((r) => r.id === row.reverts_event_id);
      if (original?.event_type === "hand") return null;
      return {
        boldText: `${name}'s`,
        suffix: ` ${originalNoun(original?.event_type ?? "")} undone`,
        dimmed: true,
        amountPence: null,
        amountColor: null,
        signPrefix: "",
      };
    }
    case "exchange":
      // The live log already wrote the full sentence ("Toby exchanged 20 Red
      // + 4 White for 2 Blue") into `label` — split off the bold name the
      // same way every other row here does, rather than re-deriving it.
      return {
        boldText: name,
        suffix: row.label.startsWith(name) ? row.label.slice(name.length) : ` ${row.label}`,
        dimmed: false,
        // Net value is unchanged by an exchange — nothing to highlight in £.
        amountPence: null,
        amountColor: null,
        signPrefix: "",
      };
    case "hand": {
      // The host can change their mind all night: only the one that counts is shown.
      const best = savedNightHand(allRows);
      if (best?.id !== row.id) return null;
      return {
        boldText: name,
        suffix: ` had the Hand of the Night: ${nightHandWords(best.hand)}`,
        dimmed: false,
        amountPence: null,
        amountColor: null,
        signPrefix: "",
      };
    }
    default:
      return null;
  }
}
