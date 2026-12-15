// Data for the live poll link-preview image (/api/share/poll).
//
// Public-safe by construction: only dates and yes-vote COUNTS leave this
// module. No user ids, names or per-person responses are ever returned.
// It reads with the service client because rsvps are not anon-readable, but
// the rsvps query selects just the option id of each "yes".

import type { SupabaseClient } from "@supabase/supabase-js";
import { createSupabaseServiceClient } from "@/lib/supabase/service";
import { fetchPushSendRefs, todayIsoLondon } from "@/lib/push-sends";
import { DEFAULT_MIN_PLAYERS } from "@/lib/polls";
import { loadAutoConfirmSettings } from "@/lib/auto-confirm-settings";

export const MAX_POLL_TILES = 4;

export type PollTile = {
  date: string; // YYYY-MM-DD
  label: string; // "Fri 8 Jan"
  yes: number;
  min: number;
  confirmed: boolean;
  gameOn: boolean; // yes >= min (or confirmed)
};

type PollRow = { id: string; status: string; confirmed_option_id: string | null };
type OptionRow = { id: string; poll_id: string; game_date: string };

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

/** "2026-01-08" -> "Thu 8 Jan". Pure calendar maths, no timezone involved. */
export function formatPollTileDate(iso: string): string {
  const [y, m, d] = iso.split("-").map(Number);
  if (!y || !m || !d) return iso;
  const dow = new Date(Date.UTC(y, m - 1, d)).getUTCDay();
  return `${DAYS[dow]} ${d} ${MONTHS[m - 1]}`;
}

type Candidate = { option: OptionRow; confirmed: boolean };

/**
 * Which options can appear on the card. Open polls contribute every option,
 * confirmed polls only their confirmed option; past dates are dropped. A date
 * the admin locked in with "Confirm this date" (a push_sends "game-confirmed"
 * row, ref = YYYY-MM-DD) counts as confirmed whatever its poll's status.
 */
function candidateOptions(
  polls: readonly PollRow[],
  options: readonly OptionRow[],
  today: string,
  confirmedDates: ReadonlySet<string>,
): Candidate[] {
  const pollById = new Map(polls.map((p) => [p.id, p]));
  const out: Candidate[] = [];
  for (const o of options) {
    const poll = pollById.get(o.poll_id);
    if (!poll || o.game_date < today) continue;
    const pollConfirmed = poll.status === "confirmed";
    if (pollConfirmed && poll.confirmed_option_id !== o.id) continue;
    if (!pollConfirmed && poll.status !== "open") continue;
    out.push({ option: o, confirmed: pollConfirmed || confirmedDates.has(o.game_date) });
  }
  return out;
}

/**
 * Next dates to show (a fixed four-slot card), soonest first. See candidateOptions for which
 * options qualify.
 */
export function buildPollTiles(
  polls: readonly PollRow[],
  options: readonly OptionRow[],
  yesByOption: ReadonlyMap<string, number>,
  today: string,
  min: number = DEFAULT_MIN_PLAYERS,
  limit: number = MAX_POLL_TILES,
  confirmedDates: ReadonlySet<string> = new Set(),
): PollTile[] {
  const tiles: PollTile[] = [];
  const seen = new Set<string>();
  for (const { option: o, confirmed } of candidateOptions(polls, options, today, confirmedDates)) {
    // Same date can appear in two polls (e.g. a re-opened weekend): keep the first, prefer confirmed.
    if (seen.has(o.game_date)) {
      if (!confirmed) continue;
      const idx = tiles.findIndex((t) => t.date === o.game_date);
      if (idx >= 0) tiles.splice(idx, 1);
    }
    seen.add(o.game_date);
    const yes = yesByOption.get(o.id) ?? 0;
    tiles.push({
      date: o.game_date,
      label: formatPollTileDate(o.game_date),
      yes,
      min,
      confirmed,
      gameOn: confirmed || yes >= min,
    });
  }
  tiles.sort((a, b) => a.date.localeCompare(b.date));
  return tiles.slice(0, limit);
}

/**
 * Ids of every option sitting on one of the dates the card shows (the same
 * date can have an option in two polls). Used to judge "has voted" against
 * exactly the dates on the poster.
 */
export function optionIdsForTiles(
  polls: readonly PollRow[],
  options: readonly OptionRow[],
  tiles: readonly PollTile[],
  today: string,
  confirmedDates: ReadonlySet<string> = new Set(),
): Set<string> {
  const dates = new Set(tiles.map((t) => t.date));
  return new Set(
    candidateOptions(polls, options, today, confirmedDates)
      .filter((c) => dates.has(c.option.game_date))
      .map((c) => c.option.id),
  );
}

export type PollTilesResult = {
  /** false when the data could not be read: callers must not present `tiles` as "nothing scheduled". */
  ok: boolean;
  tiles: PollTile[];
  /** Option ids on the displayed dates (see optionIdsForTiles). */
  optionIds: Set<string>;
};

/**
 * Upcoming poll tiles. `ok: false` signals a data error (so the image routes
 * can avoid caching a blank card); having nothing to show is `ok: true` with
 * no tiles. Pass `sb` to reuse a service client.
 */
export async function fetchPollTiles(sb?: SupabaseClient): Promise<PollTilesResult> {
  try {
    const client = sb ?? createSupabaseServiceClient();
    const today = todayIsoLondon();
    const empty: PollTilesResult = { ok: true, tiles: [], optionIds: new Set() };
    const { data: polls, error: pErr } = await client
      .from("polls")
      .select("id, status, confirmed_option_id")
      .in("status", ["open", "confirmed"]);
    if (pErr) throw new Error(`polls: ${pErr.message}`);
    if (!polls || polls.length === 0) return empty;
    const { data: opts, error: oErr } = await client
      .from("poll_options")
      .select("id, poll_id, game_date")
      .in("poll_id", (polls as PollRow[]).map((p) => p.id))
      .gte("game_date", today)
      .order("game_date", { ascending: true });
    if (oErr) throw new Error(`options: ${oErr.message}`);
    if (!opts || opts.length === 0) return empty;
    const [{ data: yes, error: rErr }, confirmedRes] = await Promise.all([
      client
        .from("rsvps")
        .select("poll_option_id")
        .in("poll_option_id", (opts as OptionRow[]).map((o) => o.id))
        .eq("response", "yes"),
      fetchPushSendRefs(client, "game-confirmed"),
    ]);
    if (rErr) throw new Error(`rsvps: ${rErr.message}`);
    if (confirmedRes.error) throw new Error(`confirmed dates: ${confirmedRes.error}`);
    const counts = new Map<string, number>();
    for (const r of (yes ?? []) as { poll_option_id: string }[]) {
      counts.set(r.poll_option_id, (counts.get(r.poll_option_id) ?? 0) + 1);
    }
    const confirmedDates = confirmedRes.refs;
    const tiles = buildPollTiles(
      polls as PollRow[], opts as OptionRow[], counts, today, (await loadAutoConfirmSettings(client)).quorum, MAX_POLL_TILES, confirmedDates,
    );
    return {
      ok: true,
      tiles,
      optionIds: optionIdsForTiles(polls as PollRow[], opts as OptionRow[], tiles, today, confirmedDates),
    };
  } catch (err) {
    console.warn("[poll-og] data fetch failed:", err instanceof Error ? err.message : err);
    return { ok: false, tiles: [], optionIds: new Set() };
  }
}
