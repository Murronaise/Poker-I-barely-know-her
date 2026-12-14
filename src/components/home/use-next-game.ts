"use client";

import { useEffect, useState } from "react";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";
import { type Poll, type PollOption, type Rsvp, tallyPoll } from "@/lib/polls";
import { fetchVotersWithAvatars, type VoterAvatar } from "@/lib/player-avatars";
import { todayUk } from "@/lib/format";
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
 * The next game to show in the home hero, from the same yearly calendar poll
 * PollBanner reads (weekend_start_date = Jan 1). Confirmed = the poll's
 * confirmed option, or any option whose yes votes reach min_players. Otherwise,
 * if there are upcoming options, we report an open poll to vote on.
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
        const year = new Date().getFullYear();
        const { data: pollData } = await sb
          .from("polls")
          .select("*")
          .eq("weekend_start_date", `${year}-01-01`)
          .limit(1)
          .maybeSingle();
        if (cancelled) return;
        if (!pollData) {
          setState({ loading: false, next: null });
          return;
        }
        const [{ data: optsData }, { data: rsvpsData }] = await Promise.all([
          sb.from("poll_options").select("*").eq("poll_id", pollData.id),
          sb.from("rsvps").select("*").eq("poll_id", pollData.id),
        ]);
        if (cancelled) return;
        const poll = {
          ...(pollData as Poll),
          options: (optsData as PollOption[]) ?? [],
          rsvps: (rsvpsData as Rsvp[]) ?? [],
        };
        const tallies = tallyPoll(poll);
        const minPlayers = poll.min_players ?? 4;
        // UK-anchored "today" (E6) — this is a client component, so `new
        // Date()` alone would read the visitor's own device timezone, which
        // can disagree with the UK calendar day near midnight during BST.
        const todayIso = toIsoDate(todayUk());
        const upcoming = poll.options
          .filter((o) => o.game_date >= todayIso)
          .sort((a, b) => a.game_date.localeCompare(b.game_date));
        const signedIn = !!me?.id;

        const confirmed = upcoming.find(
          (o) => o.id === poll.confirmed_option_id || (tallies.get(o.id)?.yes ?? 0) >= minPlayers,
        );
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
