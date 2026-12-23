"use client";

import { useCallback, useEffect, useState } from "react";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";
import { type Poll, type PollOption, type Rsvp, type RsvpResponse, tallyPoll } from "@/lib/polls";
import { fetchVotersWithAvatars, type VoterAvatar } from "@/lib/player-avatars";
import { todayUk } from "@/lib/format";
import { nightCountdown, pickNextGame } from "@/lib/next-game";
import { frontRunners, leadingWeekend, playableWeekends } from "@/lib/playable-weekends";
import { useRemembered } from "@/lib/use-remembered";
import { useSignedInUserCtx } from "./SignedInUserContext";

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

export type NextGameState = {
  loading: boolean;
  next: NextGame;
  /** Read it all again (after a vote). What's on screen stays until it's back. */
  reload: () => void;
};

// Reads back the local Y/M/D of whatever Date it's given — correct here only
// because todayUk() (below) already anchors "today" to the UK calendar day
// before this runs, same convention as src/lib/bank-holidays.ts's toIsoDate.
function toIsoDate(d: Date): string {
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  const dd = String(d.getDate()).padStart(2, "0");
  return `${d.getFullYear()}-${mm}-${dd}`;
}

/**
 * The next game to show in the home hero, from the same yearly calendar polls
 * MeDashboard reads (this year and next). Confirmed = the date is locked in
 * (a push_sends "game-confirmed" row) or is a poll's confirmed option; votes
 * alone never confirm a night. Otherwise, if there are upcoming options, we
 * report an open poll to vote on, with whichever night is in front. A failed
 * read shows nothing at all.
 *
 * `playedThrough` is the date of the last game that's finished (YYYY-MM-DD).
 * Nights up to and including it are over, so once tonight's game has been
 * saved this moves on to the next one instead of still saying "Tonight".
 */
export function useNextGame(playedThrough = ""): NextGameState {
  const { user: me, loading: userLoading } = useSignedInUserCtx();
  const [state, setState] = useRemembered<Omit<NextGameState, "reload">>(`next game after ${playedThrough}`, {
    loading: true,
    next: null,
  });
  const [version, setVersion] = useState(0);
  const reload = useCallback(() => setVersion((v) => v + 1), []);

  useEffect(() => {
    // Wait for the shared identity resolve (SignedInUserProvider); this
    // effect re-runs whenever the signed-in user changes (sign-in/out),
    // which refetches poll data the same way the old onAuthStateChange
    // subscription did.
    if (userLoading) return;
    let cancelled = false;
    const sb = createSupabaseBrowserClient();

    const load = async () => {
      try {
        const year = todayUk().getFullYear();
        const { data: pollData, error: pollsError } = await sb
          .from("polls")
          .select("*")
          .in("weekend_start_date", [`${year}-01-01`, `${year + 1}-01-01`])
          .order("weekend_start_date");
        if (pollsError) throw pollsError;
        if (cancelled) return;
        const polls = (pollData as Poll[] | null) ?? [];
        if (polls.length === 0) {
          setState({ loading: false, next: null });
          return;
        }
        const pollIds = polls.map((p) => p.id);
        const [opts, votes, locks] = await Promise.all([
          sb.from("poll_options").select("*").in("poll_id", pollIds),
          sb.from("rsvps").select("*").in("poll_id", pollIds),
          sb.from("push_sends").select("ref").eq("kind", "game-confirmed"),
        ]);
        const readError = opts.error ?? votes.error ?? locks.error;
        if (readError) throw readError;
        if (cancelled) return;
        const poll = {
          ...polls[0],
          options: ((opts.data as PollOption[]) ?? []).filter((o) => o.game_date > playedThrough),
          rsvps: (votes.data as Rsvp[]) ?? [],
        };
        const tallies = tallyPoll(poll);
        // UK-anchored "today" (E6) — this is a client component, so `new
        // Date()` alone would read the visitor's own device timezone, which
        // can disagree with the UK calendar day near midnight during BST.
        const todayIso = toIsoDate(todayUk());
        const { upcoming, confirmed } = pickNextGame(
          poll.options,
          new Set(((locks.data ?? []) as { ref: string }[]).map((r) => r.ref)),
          new Set(polls.map((p) => p.confirmed_option_id)),
          todayIso,
        );
        const signedIn = !!me?.id;
        const myVoteOn = async (option: PollOption): Promise<{ myVote: RsvpResponse | null; addedBy: string | null }> => {
          const vote = poll.rsvps.find((r) => !!me && r.user_id === me.id && r.poll_option_id === option.id);
          if (!vote?.added_by) return { myVote: vote?.response ?? null, addedBy: null };
          const [host] = await fetchVotersWithAvatars(sb, [vote.added_by]).catch(() => []);
          return { myVote: vote.response, addedBy: host?.name ?? "the host" };
        };
        // The faces are a nice extra: without them the count still shows.
        const votersFor = async (options: PollOption[]): Promise<VoterAvatar[]> => {
          try {
            const ids = new Set(options.flatMap((o) => tallies.get(o.id)?.voters.yes ?? []));
            const found = await fetchVotersWithAvatars(sb, [...ids]);
            return found.sort((a, b) => a.name.localeCompare(b.name));
          } catch {
            return [];
          }
        };

        if (confirmed) {
          const [voters, mine] = await Promise.all([votersFor([confirmed]), myVoteOn(confirmed)]);
          if (cancelled) return;
          setState({
            loading: false,
            next: {
              kind: "confirmed",
              option: confirmed,
              dateIso: confirmed.game_date,
              countdown: nightCountdown(confirmed.game_date, todayIso),
              startTime: confirmed.start_time,
              yes: tallies.get(confirmed.id)?.yes ?? 0,
              signedIn,
              ...mine,
              voters,
            },
          });
          return;
        }
        if (upcoming.length > 0) {
          const weekends = playableWeekends(poll.options, todayUk());
          const leaders = frontRunners(leadingWeekend(weekends, tallies)?.nights ?? [], tallies);
          const [voters, mine] = await Promise.all([
            votersFor(leaders),
            leaders.length === 1 ? myVoteOn(leaders[0]) : { myVote: null, addedBy: null },
          ]);
          if (cancelled) return;
          const nightIds = new Set(weekends.flatMap((w) => w.nights).map((n) => n.id));
          setState({
            loading: false,
            next: {
              kind: "open",
              signedIn,
              voted: !!me && poll.rsvps.some((r) => r.user_id === me.id && nightIds.has(r.poll_option_id)),
              leader:
                leaders.length > 0
                  ? {
                      nights: leaders,
                      yes: tallies.get(leaders[0].id)?.yes ?? 0,
                      voters,
                      ...mine,
                    }
                  : null,
            },
          });
          return;
        }
        setState({ loading: false, next: null });
      } catch {
        if (!cancelled) setState({ loading: false, next: null });
      }
    };

    void load();
    return () => {
      cancelled = true;
    };
    // Re-run only when the signed-in id (or its loading state) changes, not
    // on every re-render of the `me` object reference from context.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [me?.id, userLoading, playedThrough, version]);

  return { ...state, reload };
}
