// Data for the live poll link-preview image (/api/share/poll).
//
// Public-safe by construction: only dates and yes-vote COUNTS leave this
// module. No user ids, names or per-person responses are ever returned.
// It reads with the service client because rsvps are not anon-readable, but
// the rsvps query selects just the option id of each "yes".

import { createSupabaseServiceClient } from "@/lib/supabase/service";
import { todayIsoLondon } from "@/lib/push-sends";
import { DEFAULT_MIN_PLAYERS } from "@/lib/polls";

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

/**
 * Next dates to show (a fixed four-slot card): open polls contribute every option, confirmed polls
 * only their confirmed option; past dates are dropped. Soonest first.
 */
export function buildPollTiles(
  polls: readonly PollRow[],
  options: readonly OptionRow[],
  yesByOption: ReadonlyMap<string, number>,
  today: string,
  min: number = DEFAULT_MIN_PLAYERS,
  limit: number = MAX_POLL_TILES,
): PollTile[] {
  const pollById = new Map(polls.map((p) => [p.id, p]));
  const tiles: PollTile[] = [];
  const seen = new Set<string>();
  for (const o of options) {
    const poll = pollById.get(o.poll_id);
    if (!poll || o.game_date < today) continue;
    const confirmed = poll.status === "confirmed";
    if (confirmed && poll.confirmed_option_id !== o.id) continue;
    if (!confirmed && poll.status !== "open") continue;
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

/** Upcoming poll tiles, or [] if there's nothing to show / anything fails. */
export async function fetchPollTiles(): Promise<PollTile[]> {
  try {
    const sb = createSupabaseServiceClient();
    const today = todayIsoLondon();
    const { data: polls, error: pErr } = await sb
      .from("polls")
      .select("id, status, confirmed_option_id")
      .in("status", ["open", "confirmed"]);
    if (pErr || !polls || polls.length === 0) return [];
    const { data: opts, error: oErr } = await sb
      .from("poll_options")
      .select("id, poll_id, game_date")
      .in("poll_id", (polls as PollRow[]).map((p) => p.id))
      .gte("game_date", today)
      .order("game_date", { ascending: true });
    if (oErr || !opts || opts.length === 0) return [];
    const { data: yes, error: rErr } = await sb
      .from("rsvps")
      .select("poll_option_id")
      .in("poll_option_id", (opts as OptionRow[]).map((o) => o.id))
      .eq("response", "yes");
    if (rErr) return [];
    const counts = new Map<string, number>();
    for (const r of (yes ?? []) as { poll_option_id: string }[]) {
      counts.set(r.poll_option_id, (counts.get(r.poll_option_id) ?? 0) + 1);
    }
    return buildPollTiles(polls as PollRow[], opts as OptionRow[], counts, today);
  } catch (err) {
    console.warn("[poll-og] data fetch failed:", err instanceof Error ? err.message : err);
    return [];
  }
}
