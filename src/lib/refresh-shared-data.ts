// Browser-side helper: after a successful write to games, players,
// deletions, settlements or account names, drop the server's cached copy so
// server-rendered pages (home, leaderboards, stats, profiles) show it next
// load. Never throws: the write already succeeded, and the cache also
// refreshes on its own within a few minutes (see shared-data.ts).

import { refreshNextGame, refreshSharedData } from "@/app/actions/shared-data";

export async function refreshSharedDataSafely(): Promise<void> {
  try {
    await refreshSharedData();
  } catch (err) {
    console.warn("[shared-data] cache refresh failed", err);
  }
}

/** The same for Home's next-game card, after a write to votes. */
export async function refreshNextGameSafely(): Promise<void> {
  try {
    await refreshNextGame();
  } catch (err) {
    console.warn("[next-game] cache refresh failed", err);
  }
}
