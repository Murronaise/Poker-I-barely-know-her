"use client";

// The next nights a new player can say yes to. Read in their own browser once
// they're in: who's voted is only for people with an account, so it must never
// be part of the page the link opens.

import { useEffect, useState } from "react";
import { todayUk } from "@/lib/format";
import { playableWeekends } from "@/lib/playable-weekends";
import { fetchVotersWithAvatars, type VoterAvatar } from "@/lib/player-avatars";
import type { Poll, PollOption, Rsvp } from "@/lib/polls";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";

const MAX_NIGHTS = 3;

export type WelcomeNight = {
  option: PollOption;
  /** Who's said yes, apart from them. */
  going: VoterAvatar[];
  mine: Rsvp | undefined;
};
export type WelcomeNights =
  | { status: "loading" }
  | { status: "failed" }
  | { status: "ready"; userId: string; nights: WelcomeNight[] };

export function useWelcomeNights(): WelcomeNights {
  const [state, setState] = useState<WelcomeNights>({ status: "loading" });
  useEffect(() => {
    let cancelled = false;
    const load = async (): Promise<WelcomeNights> => {
      const sb = createSupabaseBrowserClient();
      const { data: auth } = await sb.auth.getUser();
      if (!auth.user) return { status: "failed" };
      const userId = auth.user.id;
      const year = todayUk().getFullYear();
      const polls = await sb.from("polls").select("id").in("weekend_start_date", [`${year}-01-01`, `${year + 1}-01-01`]);
      if (polls.error) throw polls.error;
      const pollIds = (polls.data as Pick<Poll, "id">[]).map((p) => p.id);
      if (pollIds.length === 0) return { status: "ready", userId, nights: [] };
      const options = await sb.from("poll_options").select("*").in("poll_id", pollIds);
      if (options.error) throw options.error;
      const next = playableWeekends(options.data as PollOption[], todayUk()).flatMap((w) => w.nights).slice(0, MAX_NIGHTS);
      if (next.length === 0) return { status: "ready", userId, nights: [] };
      const votes = await sb.from("rsvps").select("*").in("poll_option_id", next.map((o) => o.id));
      if (votes.error) throw votes.error;
      const rsvps = votes.data as Rsvp[];
      const yes = rsvps.filter((r) => r.response === "yes" && r.user_id !== userId);
      // The faces are a nice extra: without them they can still vote.
      const people = await fetchVotersWithAvatars(sb, [...new Set(yes.map((r) => r.user_id))]).catch(() => []);
      return {
        status: "ready",
        userId,
        nights: next.map((option) => ({
          option,
          going: people.filter((p) => yes.some((r) => r.poll_option_id === option.id && r.user_id === p.userId)),
          mine: rsvps.find((r) => r.poll_option_id === option.id && r.user_id === userId),
        })),
      };
    };
    load()
      .catch((err): WelcomeNights => {
        console.error("[welcome] couldn't load the nights", err);
        return { status: "failed" };
      })
      .then((next) => {
        if (!cancelled) setState(next);
      });
    return () => {
      cancelled = true;
    };
  }, []);
  return state;
}
