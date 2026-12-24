// What the next-game card is worked out from, and the one read that fetches it.
// Used by the server (src/lib/shared-next-game.ts) and by the browser
// (use-next-game.ts), so both start from the same rows. No React and no
// cookies here: what comes back depends only on the client it's given.

import type { SupabaseClient } from "@supabase/supabase-js";
import type { Poll, PollOption, Rsvp } from "./polls";
import type { VoterAvatar } from "./player-avatars";
import { lastPointsNightDate } from "./points-nights-db";
import { readAll } from "./read-all";

export type NextGameVote = Pick<Rsvp, "poll_option_id" | "user_id" | "response" | "added_by">;

export type NextGameData = {
  /** Each yearly poll's confirmed option, if it has one. */
  confirmedOptionIds: (string | null)[];
  /** Nights from today on that the card could need. */
  options: PollOption[];
  /** Everyone's answers for those nights. */
  rsvps: NextGameVote[];
  /** Locked-in dates, YYYY-MM-DD. */
  lockedDates: string[];
  /** Name and photo of everyone who's in, and of any host who answered for someone. */
  voters: VoterAvatar[];
  /** Date of the last points night, or "". It isn't in the games list, but its night's over too. */
  lastPointsNight: string;
};

/** How far ahead open nights are kept: comfortably past the three weekends the card looks at. */
const DAYS_AHEAD = 150;

/** Everything but the voters' names and photos (see `voterIds`). Throws if any read fails. */
export async function readNights(sb: SupabaseClient, todayIso: string): Promise<Omit<NextGameData, "voters">> {
  const year = Number(todayIso.slice(0, 4));
  const polls = await sb
    .from("polls")
    .select("*")
    .in("weekend_start_date", [`${year}-01-01`, `${year + 1}-01-01`])
    .order("weekend_start_date");
  if (polls.error) throw polls.error;
  const found = (polls.data ?? []) as Poll[];
  if (found.length === 0) return { confirmedOptionIds: [], options: [], rsvps: [], lockedDates: [], lastPointsNight: "" };

  const pollIds = found.map((p) => p.id);
  const [opts, votes, locks, lastPointsNight] = await Promise.all([
    sb.from("poll_options").select("*").in("poll_id", pollIds).gte("game_date", todayIso).order("game_date"),
    readAll<Rsvp>((from, to) => sb.from("rsvps").select("*").in("poll_id", pollIds).order("id").range(from, to)),
    sb.from("push_sends").select("ref").eq("kind", "game-confirmed"),
    lastPointsNightDate(sb),
  ]);
  const error = opts.error ?? votes.error ?? locks.error;
  if (error) throw error;

  const confirmedOptionIds = found.map((p) => p.confirmed_option_id);
  const lockedDates = ((locks.data ?? []) as { ref: string }[]).map((r) => r.ref).filter((d) => d >= todayIso);
  const until = new Date(Date.parse(`${todayIso}T00:00:00Z`) + DAYS_AHEAD * 86_400_000).toISOString().slice(0, 10);
  // The soonest night stays however far off it is: it says there's a calendar to vote on.
  const options = ((opts.data ?? []) as PollOption[]).filter(
    (o, i) => i === 0 || o.game_date <= until || lockedDates.includes(o.game_date) || confirmedOptionIds.includes(o.id),
  );
  const kept = new Set(options.map((o) => o.id));
  const rsvps = (votes.data ?? [])
    .filter((r) => kept.has(r.poll_option_id))
    .map(({ poll_option_id, user_id, response, added_by }) => ({ poll_option_id, user_id, response, added_by }));
  return { confirmedOptionIds, options, rsvps, lockedDates, lastPointsNight };
}

/** Whose names the card can show. */
export function voterIds(rsvps: readonly NextGameVote[]): string[] {
  const ids = rsvps.flatMap((r) => [r.response === "yes" ? r.user_id : null, r.added_by ?? null]);
  return [...new Set(ids.filter((id): id is string => !!id))];
}
