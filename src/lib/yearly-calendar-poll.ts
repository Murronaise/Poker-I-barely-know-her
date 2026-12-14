// Insert the single `polls` row for a year's Yearly Calendar, tolerating the
// double-submit race (backlog C7).
//
// initialize-calendar/route.ts checks for an existing row before inserting,
// but two near-simultaneous calls can both pass that check. Once
// supabase/migrations/20261214_polls_weekend_start_unique.sql is applied,
// the database rejects the loser's insert with a unique violation (23505);
// this helper then re-reads the winner's row and reports it as already
// existing, so the caller can answer `created: false` instead of a 500.
// Before that migration is applied, 23505 never happens and this behaves
// exactly like a plain insert.

import type { SupabaseClient } from "@supabase/supabase-js";

/** Postgres unique_violation. */
export const UNIQUE_VIOLATION = "23505";

export type YearlyCalendarPollRow = {
  weekend_start_date: string;
  status: "open";
  created_by: string;
  notes: string;
  min_players: number;
};

export type InsertYearlyCalendarPollResult =
  | { kind: "created"; pollId: string }
  | { kind: "exists"; pollId: string }
  | { kind: "error"; message: string };

export async function insertYearlyCalendarPoll(
  sb: SupabaseClient,
  row: YearlyCalendarPollRow,
): Promise<InsertYearlyCalendarPollResult> {
  const { data: inserted, error: insertErr } = await sb
    .from("polls")
    .insert(row)
    .select("id")
    .single();

  if (!insertErr && inserted) {
    return { kind: "created", pollId: (inserted as { id: string }).id };
  }

  if (insertErr?.code === UNIQUE_VIOLATION) {
    // Another request created this year's row between our check and our
    // insert. Same lookup as the route's "already initialized" check.
    const { data: existing, error: readErr } = await sb
      .from("polls")
      .select("id")
      .eq("weekend_start_date", row.weekend_start_date)
      .limit(1);
    const first = (existing as { id: string }[] | null)?.[0];
    if (first) return { kind: "exists", pollId: first.id };
    return {
      kind: "error",
      message: readErr?.message ?? insertErr.message,
    };
  }

  return { kind: "error", message: insertErr?.message ?? "Failed to insert poll" };
}
