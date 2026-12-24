// Which calendar night the home hero shows (pure, no I/O).

import type { NextGameData } from "./next-game-data";
import type { VoterAvatar } from "./player-avatars";
import { frontRunners, leadingWeekend, playableWeekends } from "./playable-weekends";
import { tallyPoll, type PollOption, type RsvpResponse } from "./polls";

export type NextGame =
  | {
      kind: "confirmed";
      option: PollOption;
      dateIso: string;
      /** "Tonight", "In 5 days", … */
      countdown: string;
      startTime: string;
      yes: number;
      signedIn: boolean;
      myVote: RsvpResponse | null;
      /** The host who added my answer for me, or null if it's my own. */
      addedBy: string | null;
      /** Yes-voters for this date, resolved to name + avatar for a face stack. */
      voters: VoterAvatar[];
    }
  | {
      kind: "open";
      signedIn: boolean;
      /** I've answered for at least one of the nights coming up. */
      voted: boolean;
      /** The night with the most people in, out of the weekends we'd really play; several nights if they're level. */
      leader: {
        nights: PollOption[];
        yes: number;
        voters: VoterAvatar[];
        /** My answer, when one night is out in front on its own. */
        myVote: RsvpResponse | null;
        /** The host who added it for me, or null if it's my own. */
        addedBy: string | null;
      } | null;
    }
  | null;

/**
 * The next game, from the yearly calendar. Confirmed = the date is locked in
 * or is a poll's confirmed option; votes alone never confirm a night.
 * Otherwise, if there are upcoming options, an open poll to vote on, with
 * whichever night is in front. Null if there's nothing coming.
 */
export function workOutNextGame(
  data: NextGameData,
  {
    userId,
    todayIso,
    playedThrough = "",
  }: {
    /** Who's looking, or null while signed out (or not known yet). */
    userId: string | null;
    /** The UK calendar day, YYYY-MM-DD. */
    todayIso: string;
    /** Date of the last finished game: nights up to and including it are over. */
    playedThrough?: string;
  },
): NextGame {
  const over = playedThrough > data.lastPointsNight ? playedThrough : data.lastPointsNight;
  const options = data.options.filter((o) => o.game_date > over);
  const tallies = tallyPoll({ options, rsvps: data.rsvps });
  const { upcoming, confirmed } = pickNextGame(
    options,
    new Set(data.lockedDates),
    new Set(data.confirmedOptionIds),
    todayIso,
  );
  const signedIn = !!userId;
  const myVoteOn = (option: PollOption): { myVote: RsvpResponse | null; addedBy: string | null } => {
    const vote = data.rsvps.find((r) => r.user_id === userId && r.poll_option_id === option.id);
    if (!vote?.added_by) return { myVote: vote?.response ?? null, addedBy: null };
    const host = data.voters.find((v) => v.userId === vote.added_by);
    return { myVote: vote.response, addedBy: host?.name ?? "the host" };
  };
  const votersFor = (nights: PollOption[]): VoterAvatar[] => {
    const ids = new Set(nights.flatMap((o) => tallies.get(o.id)?.voters.yes ?? []));
    return data.voters.filter((v) => ids.has(v.userId)).sort((a, b) => a.name.localeCompare(b.name, "en-GB"));
  };

  if (confirmed) {
    return {
      kind: "confirmed",
      option: confirmed,
      dateIso: confirmed.game_date,
      countdown: nightCountdown(confirmed.game_date, todayIso),
      startTime: confirmed.start_time,
      yes: tallies.get(confirmed.id)?.yes ?? 0,
      signedIn,
      ...myVoteOn(confirmed),
      voters: votersFor([confirmed]),
    };
  }
  if (upcoming.length === 0) return null;
  const [y, m, d] = todayIso.split("-").map(Number);
  const weekends = playableWeekends(options, new Date(y, m - 1, d));
  const leaders = frontRunners(leadingWeekend(weekends, tallies)?.nights ?? [], tallies);
  const nightIds = new Set(weekends.flatMap((w) => w.nights).map((n) => n.id));
  return {
    kind: "open",
    signedIn,
    voted: signedIn && data.rsvps.some((r) => r.user_id === userId && nightIds.has(r.poll_option_id)),
    leader:
      leaders.length > 0
        ? {
            nights: leaders,
            yes: tallies.get(leaders[0].id)?.yes ?? 0,
            voters: votersFor(leaders),
            ...(leaders.length === 1 ? myVoteOn(leaders[0]) : { myVote: null, addedBy: null }),
          }
        : null,
  };
}

/**
 * The upcoming options (today onwards, soonest first) and the first of them
 * that is actually confirmed: its date is locked in, or a poll names it as its
 * confirmed option.
 */
export function pickNextGame<T extends { id: string; game_date: string }>(
  options: readonly T[],
  confirmedDates: ReadonlySet<string>,
  confirmedOptionIds: ReadonlySet<string | null | undefined>,
  todayIso: string,
): { upcoming: T[]; confirmed: T | undefined } {
  const upcoming = options
    .filter((o) => o.game_date >= todayIso)
    .sort((a, b) => a.game_date.localeCompare(b.game_date));
  const confirmed = upcoming.find(
    (o) => confirmedDates.has(o.game_date) || confirmedOptionIds.has(o.id),
  );
  return { upcoming, confirmed };
}

/** How far off a night is, in the words people use: "Tonight", "Tomorrow", "In 5 days", "In 3 weeks". */
export function nightCountdown(nightIso: string, todayIso: string): string {
  const day = (iso: string) => Date.parse(`${iso}T00:00:00Z`) / 86_400_000;
  const days = Math.round(day(nightIso) - day(todayIso));
  if (days <= 0) return "Tonight";
  if (days === 1) return "Tomorrow";
  if (days < 14) return `In ${days} days`;
  return `In ${Math.round(days / 7)} weeks`;
}
