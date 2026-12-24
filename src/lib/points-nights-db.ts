// Finished points nights in the database (supabase/migrations/20261226_points_nights.sql).
// Until that's applied there are none, and the new-game page doesn't offer them.

import type { SupabaseClient } from "@supabase/supabase-js";
import { pointsNightDate, pointsNightFromRow, whyNotSaved, type PointsNight, type PointsRow } from "./points-night";
import { readAll } from "./read-all";
import { refreshNextGameSafely, refreshSharedDataSafely } from "./refresh-shared-data";

const COLUMNS = "id, played_at, minutes, location, starting_chips, players";
/** The table isn't there: PostgREST says PGRST205, Postgres 42P01. */
const isMissing = (e: { code?: string | null } | null | undefined) => e?.code === "PGRST205" || e?.code === "42P01";

/** Every points night, newest first. Throws if they can't be read; none if the table isn't there. */
export async function fetchPointsNights(sb: SupabaseClient): Promise<PointsNight[]> {
  const { data, error } = await readAll<PointsRow>((from, to) =>
    sb.from("points_nights").select(COLUMNS).order("played_at", { ascending: false }).order("id").range(from, to),
  );
  if (isMissing(error)) return [];
  if (error) throw new Error(`points nights: ${error.message}`);
  return (data ?? []).flatMap((r) => pointsNightFromRow(r) ?? []);
}

/** One points night, or null if there's no such night. Throws if it can't be read. */
export async function fetchPointsNight(sb: SupabaseClient, id: string): Promise<PointsNight | null> {
  const { data, error } = await sb.from("points_nights").select(COLUMNS).eq("id", id).maybeSingle();
  if (isMissing(error)) return null;
  if (error) throw new Error(`points night: ${error.message}`);
  return data ? pointsNightFromRow(data as PointsRow) : null;
}

/** Whether points nights can be saved yet. */
export async function pointsNightsReady(sb: SupabaseClient): Promise<boolean> {
  const { error } = await sb.from("points_nights").select("id").limit(1);
  return !error;
}

/** Null means it couldn't be checked, which isn't "no". */
export async function isPointsNightSaved(sb: SupabaseClient, id: string, timeoutMs = 6000): Promise<boolean | null> {
  // Opening any live game waits for this, so a bad signal mustn't hold it up.
  const abort = new AbortController();
  const timer = setTimeout(() => abort.abort(), timeoutMs);
  try {
    const { data, error } = await sb.from("points_nights").select("id").eq("id", id).abortSignal(abort.signal).maybeSingle();
    if (isMissing(error)) return false;
    return error ? null : !!data;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

/** Which of these have finished as points nights. None if it can't be read. */
export async function savedPointsNightIds(sb: SupabaseClient, ids: string[]): Promise<Set<string>> {
  if (ids.length === 0) return new Set();
  const { data } = await sb.from("points_nights").select("id").in("id", ids);
  return new Set(((data ?? []) as { id: string }[]).map((n) => n.id));
}

/** The date of the last one, YYYY-MM-DD, or "" if there isn't one or it can't be read. */
export async function lastPointsNightDate(sb: SupabaseClient): Promise<string> {
  const { data } = await sb.from("points_nights").select(COLUMNS).order("played_at", { ascending: false }).limit(1);
  const night = data?.[0] && pointsNightFromRow(data[0] as PointsRow);
  return night ? pointsNightDate(night) : "";
}

/** The one that finished most recently, if that was since this time. For the TV. */
export async function pointsNightSavedSince(sb: SupabaseClient, since: string, playedSince: string): Promise<PointsNight | null> {
  const { data, error } = await sb
    .from("points_nights")
    .select(COLUMNS)
    .gte("created_at", since)
    .gte("played_at", playedSince)
    .order("created_at", { ascending: false })
    .limit(1);
  if (isMissing(error)) return null;
  if (error) throw new Error(`points nights: ${error.message}`);
  return data?.[0] ? pointsNightFromRow(data[0] as PointsRow) : null;
}

/** Throws if it isn't saved. Never writes over a night that already is. */
export async function savePointsNight(sb: SupabaseClient, night: PointsNight): Promise<void> {
  const problem = whyNotSaved(night.players, night.startingChips);
  if (problem) throw new Error(problem);
  const { error } = await sb.from("points_nights").insert({
    id: night.id,
    played_at: night.playedAt,
    minutes: night.minutes,
    location: night.location,
    starting_chips: night.startingChips,
    players: night.players,
  });
  if (error) throw error;
  await Promise.all([refreshSharedDataSafely(), refreshNextGameSafely()]);
}

/** Host only. Throws if nothing was deleted. */
export async function deletePointsNight(sb: SupabaseClient, id: string): Promise<void> {
  const { data, error } = await sb.from("points_nights").delete().eq("id", id).select("id");
  if (error) throw error;
  if (!data?.length) throw new Error("Nothing was deleted.");
  await Promise.all([refreshSharedDataSafely(), refreshNextGameSafely()]);
}
