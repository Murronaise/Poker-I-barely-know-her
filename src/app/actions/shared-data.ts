"use server";

// Called by the browser straight after it writes games, players, deletions,
// settlements or account names, so the server-rendered pages (home,
// leaderboards, stats, profiles) show the change on the very next load.
// Writes themselves still go browser -> Supabase with the user's own login,
// so RLS keeps deciding who may change what; this only drops the cache.

import { updateTag } from "next/cache";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { getSignedInUser } from "@/lib/supabase/current-user";
import { SHARED_DATA_TAG } from "@/lib/shared-data-tag";

export async function refreshSharedData(): Promise<void> {
  // Only signed-in people can make the writes this follows, so anonymous
  // callers can't keep emptying the cache.
  const sb = await createSupabaseServerClient();
  const user = await getSignedInUser(sb);
  if (!user) return;
  updateTag(SHARED_DATA_TAG);
}
