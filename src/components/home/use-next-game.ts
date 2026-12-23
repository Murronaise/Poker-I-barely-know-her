"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";
import { fetchVotersWithAvatars } from "@/lib/player-avatars";
import { todayUkIso } from "@/lib/format";
import { workOutNextGame, type NextGame } from "@/lib/next-game";
import { readNights, voterIds, type NextGameData } from "@/lib/next-game-data";
import { useIsMounted } from "@/lib/use-hydration";
import { useRemembered } from "@/lib/use-remembered";
import { useSignedInUserCtx } from "./SignedInUserContext";

export type { NextGame };

export type NextGameState = {
  loading: boolean;
  next: NextGame;
  /** Read it all again (after a vote). What's on screen stays until it's back. */
  reload: () => void;
};

/** What the server read for the first paint, and when it rendered. */
export type NextGameStart = { data: NextGameData; renderedAt: string };

/**
 * The next game to show in the home hero and on the vote card (see
 * workOutNextGame for what counts). With `start` there's a card from the first
 * paint, and it's read again once we know who's looking; without it, nothing
 * shows until that read is back, and a failed one shows nothing at all.
 *
 * `playedThrough` is the date of the last game that's finished (YYYY-MM-DD).
 * Nights up to and including it are over, so once tonight's game has been
 * saved this moves on to the next one instead of still saying "Tonight".
 */
export function useNextGame(playedThrough = "", start?: NextGameStart | null): NextGameState {
  const { user: me, loading: userLoading } = useSignedInUserCtx();
  const [state, setState] = useRemembered<Omit<NextGameState, "reload">>(`next game after ${playedThrough}`, {
    loading: true,
    next: null,
  });
  const [version, setVersion] = useState(0);
  const reload = useCallback(() => setVersion((v) => v + 1), []);

  // The server's rows, for whoever we know is looking. "Today" is the server's
  // until mounted, so the first render matches its HTML, even just after midnight.
  const mounted = useIsMounted();
  const fromServer = useMemo(() => {
    if (!start) return undefined;
    const todayIso = todayUkIso(mounted ? new Date() : new Date(start.renderedAt));
    return workOutNextGame(start.data, { userId: me?.id ?? null, todayIso, playedThrough });
  }, [start, mounted, me?.id, playedThrough]);
  const hasStart = !!start;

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
        // UK-anchored "today" (E6): the visitor's own timezone can disagree
        // with the UK calendar day near midnight.
        const todayIso = todayUkIso();
        const nights = await readNights(sb, todayIso);
        // The faces are a nice extra: without them the count still shows.
        const voters = await fetchVotersWithAvatars(sb, voterIds(nights.rsvps)).catch(() => []);
        if (cancelled) return;
        const next = workOutNextGame({ ...nights, voters }, { userId: me?.id ?? null, todayIso, playedThrough });
        setState({ loading: false, next });
      } catch {
        // Keep the server's card if there is one.
        if (!cancelled && !hasStart) setState({ loading: false, next: null });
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

  if (state.loading && fromServer !== undefined) return { loading: false, next: fromServer, reload };
  return { ...state, reload };
}
