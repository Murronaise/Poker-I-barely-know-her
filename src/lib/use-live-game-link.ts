"use client";

// The running game, and the right way into it for whoever's holding the phone.
// Everything that offers the live game (the strip above the phone tabs, the
// top bar, Home, Games) uses this, so they always agree.

import { createSupabaseBrowserClient } from "./supabase/client";
import { lookupIsAdminOrUnknown } from "./auth";
import { createSharedLookup } from "./shared-lookup";
import { useResumableLiveGameId } from "./live-games-db";
import { useWatchableLiveGameId } from "./live-spectator";
import { pickLiveGameLink, type LiveGameLink, type LiveGameViewer } from "./live-game-link";

const viewer = createSharedLookup<LiveGameViewer | null>(null, (set) => {
  const sb = createSupabaseBrowserClient();
  let run = 0;

  const resolve = async (email: string | null | undefined) => {
    const mine = ++run;
    if (!email) {
      set("guest");
      return;
    }
    const admin = await lookupIsAdminOrUnknown(sb, email);
    if (mine === run) set(admin === null ? "unsure" : admin ? "admin" : "player");
  };

  // Reads the stored session first (no network call), then follows log-ins and
  // log-outs. Deferred: supabase-js can deadlock if this callback itself waits
  // on another Supabase call.
  const { data } = sb.auth.onAuthStateChange((_event, session) => {
    const email = session?.user?.email;
    setTimeout(() => void resolve(email), 0);
  });

  // No signal earlier: ask again now there might be some.
  const onOnline = () => {
    if (viewer.get() !== "unsure") return;
    void sb.auth.getSession().then(({ data: d }) => resolve(d.session?.user?.email)).catch(() => {});
  };
  window.addEventListener("online", onOnline);

  return () => {
    run++;
    data.subscription.unsubscribe();
    window.removeEventListener("online", onOnline);
  };
});

/** Who's holding the phone. null until it's known (and on the server). */
export function useLiveGameViewer(): LiveGameViewer | null {
  return viewer.use();
}

export function useLiveGameLink(): LiveGameLink | null {
  const who = useLiveGameViewer();
  const resumableId = useResumableLiveGameId();
  const watchableId = useWatchableLiveGameId();
  return pickLiveGameLink({ viewer: who, resumableId, watchableId });
}
