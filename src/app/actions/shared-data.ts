"use server";

// Called by the browser straight after it writes games, players, deletions,
// settlements or account names, so the server-rendered pages (home,
// leaderboards, stats, profiles) show the change on the very next load.
// Writes themselves still go browser -> Supabase with the user's own login,
// so RLS keeps deciding who may change what; this only drops the cache.
// `refreshNextGame` does the same for Home's next-game card, after a vote.

import { updateTag } from "next/cache";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { getSignedInUser } from "@/lib/supabase/current-user";
import { NEXT_GAME_TAG, SHARED_DATA_TAG } from "@/lib/shared-data-tag";

// Only signed-in people can make the writes these follow, so anonymous
// callers can't keep emptying the caches.
async function signedIn(): Promise<boolean> {
  const sb = await createSupabaseServerClient();
  return !!(await getSignedInUser(sb));
}

export async function refreshSharedData(): Promise<void> {
  if (!(await signedIn())) return;
  updateTag(SHARED_DATA_TAG);
  // Names and photos show on the next-game card too.
  updateTag(NEXT_GAME_TAG);
}

export async function refreshNextGame(): Promise<void> {
  if (await signedIn()) updateTag(NEXT_GAME_TAG);
}
