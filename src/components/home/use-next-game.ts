"use client";

import { useEffect, useState } from "react";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";
import { getSignedInUser } from "@/lib/supabase/current-user";
import { type Poll, type PollOption, type Rsvp, tallyPoll } from "@/lib/polls";

export type NextGame =
  | {
      kind: "confirmed";
      dateIso: string;
      startTime: string;
      label: string;
      yes: number;
      signedIn: boolean;
      myVote: "yes" | "maybe" | "no" | null;
    }
  | { kind: "open"; dateIso: string; label: string; signedIn: boolean }
  | null;

export type NextGameState = { loading: boolean; next: NextGame };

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
  const [state, setState] = useState<NextGameState>({ loading: true, next: null });

  useEffect(() => {
    let cancelled = false;
    const sb = createSupabaseBrowserClient();

    const load = async () => {
      try {
        const year = new Date().getFullYear();
        const [me, { data: pollData }] = await Promise.all([
          getSignedInUser(sb),
          sb.from("polls").select("*").eq("weekend_start_date", `${year}-01-01`).limit(1).maybeSingle(),
        ]);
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
        const todayIso = toIsoDate(new Date());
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
    const { data: auth } = sb.auth.onAuthStateChange((event) => {
      if (event !== "INITIAL_SESSION") void load();
    });
    return () => {
      cancelled = true;
      auth.subscription.unsubscribe();
    };
  }, []);

  return state;
}
