"use client";

import { useEffect, useState } from "react";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";
import { type Poll, type PollOption, type Rsvp, tallyPoll } from "@/lib/polls";
import { fetchVotersWithAvatars, type VoterAvatar } from "@/lib/player-avatars";
import { todayUk } from "@/lib/format";
import { pickNextGame } from "@/lib/next-game";
import { useSignedInUserCtx } from "./SignedInUserContext";

export type NextGame =
  | {
      kind: "confirmed";
      dateIso: string;
      startTime: string;
      label: string;
      yes: number;
      signedIn: boolean;
      myVote: "yes" | "maybe" | "no" | null;
      /** Yes-voters for this date, resolved to name + avatar for a face stack. */
      voters: VoterAvatar[];
    }
  | { kind: "open"; dateIso: string; label: string; signedIn: boolean }
  | null;

export type NextGameState = { loading: boolean; next: NextGame };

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
 * report an open poll to vote on. A failed read shows nothing at all.
 */
export function useNextGame(): NextGameState {
  const { user: me, loading: userLoading } = useSignedInUserCtx();
  const [state, setState] = useState<NextGameState>({ loading: true, next: null });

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
          options: (opts.data as PollOption[]) ?? [],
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

        if (confirmed) {
          const myVote = me
            ? (poll.rsvps.find((r) => r.user_id === me.id && r.poll_option_id === confirmed.id)?.response ?? null)
            : null;
          const yesVoterIds = tallies.get(confirmed.id)?.voters.yes ?? [];
          let voters: VoterAvatar[] = [];
          try {
            voters = await fetchVotersWithAvatars(sb, yesVoterIds);
            voters.sort((a, b) => a.name.localeCompare(b.name));
          } catch {
            voters = [];
          }
          if (cancelled) return;
          setState({
            loading: false,
            next: {
              kind: "confirmed",
              dateIso: confirmed.game_date,
              startTime: confirmed.start_time,
              label: confirmed.label,
              yes: tallies.get(confirmed.id)?.yes ?? 0,
              signedIn,
              myVote,
              voters,
            },
          });
          return;
        }
        if (upcoming.length > 0) {
          setState({
            loading: false,
            next: { kind: "open", dateIso: upcoming[0].game_date, label: upcoming[0].label, signedIn },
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
  }, [me?.id, userLoading]);

  return state;
}
