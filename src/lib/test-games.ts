"use client";

// Admin "test games": try new live-game features without touching real data.
//
// A test game runs the normal live flow (/games/<id>?test=1): timer, rebuys,
// busts, mid-game adds and the end-of-game screen. The only thing marking it
// is `meta.test` inside its `live_games.state` snapshot. It is never written
// to `games` / `game_players`, and every stat, leaderboard, history page,
// recap, ledger and settlement reads only those tables (via
// fetchSavedGames / fetchEffectiveGames), so a test game can't reach them.
// It sends no push notifications and doesn't create the next monthly poll.
//
// When a test game ends, its final snapshot stays in `live_games` stamped
// with `meta.testEndedAt` instead of being deleted, so the admin can look
// back at it on /admin/test-games and delete it from there. Test rows are
// skipped by fetchActiveLiveGame, so they never light up the LIVE badge.
//
// A game that was started as a real one can still be called a test when it ends:
// endAsTest() stamps it the same way, and it takes the same route from there.
//
// No migration: `live_games` already exists and its RLS (admin-only writes)
// covers these rows.

import { toast } from "sonner";
import { askToConfirm } from "@/components/ConfirmDialog";
import { clearOfflineResumeGameId } from "./offline-resume";
import { makeSureLoggedIn } from "./really-gone";
import type { SupabaseClient } from "@supabase/supabase-js";
import {
  clearLiveGameId,
  clearLiveGameState,
  isLiveGameSnapshot,
  migrateLiveGameSnapshot,
  type LiveGameSnapshot,
} from "./live-game-store";
import { notifyLiveGamesChanged, type LiveGameSyncController } from "./live-games-db";

/** Query-string flag the create form adds to the live URL. */
export const TEST_GAME_PARAM = "test";

export type TestGameRow = {
  id: string;
  createdAt: string;
  updatedAt: string;
  state: LiveGameSnapshot;
};

/** Snapshot for a test game that has just ended. Its clock stops, so nobody's told about blinds going up. */
export function markTestGameEnded(snapshot: LiveGameSnapshot): LiveGameSnapshot {
  const now = Date.now();
  const { timer } = snapshot;
  const remainingMs = timer.endsAt ? Math.max(0, timer.endsAt - now) : timer.remainingMs;
  return {
    ...snapshot,
    timer: { ...timer, isRunning: false, endsAt: null, remainingMs },
    updatedAt: Math.max(now, (snapshot.updatedAt ?? 0) + 1),
    meta: { ...snapshot.meta, test: true, testEndedAt: now },
  };
}

/**
 * "It was a test": end a game that was started as a real one without saving a
 * night. Asks first. True once the cloud copy says it's a test, and the table
 * can be left. Otherwise it's still a real game and nothing has changed.
 */
export async function endAsTest(sync: LiveGameSyncController, gameId: string, snapshot: LiveGameSnapshot): Promise<boolean> {
  const sure = await askToConfirm({
    title: "Was this a test?",
    body: "It ends now and nothing gets saved: no results, stats or money owed. You can look back at it in Test games.",
    confirmLabel: "It was a test",
    tone: "danger",
  });
  if (!sure) return false;
  const id = toast.loading("Ending the test");
  const ended = markTestGameEnded(snapshot);
  sync.update(ended);
  const settled = await Promise.race([
    sync.prepareFinalize(),
    new Promise<"unreachable">((done) => setTimeout(() => done("unreachable"), 20_000)),
  ]);
  // Looked up, not assumed: a change made at the table meanwhile would have gone over the top of it.
  if (settled === "ok" && sync.getSharedSnapshot()?.meta?.testEndedAt) {
    clearLiveGameId();
    clearOfflineResumeGameId();
    clearLiveGameState(gameId);
    notifyLiveGamesChanged();
    toast.success("Ended as a test. Nothing was saved.", { id });
    return true;
  }
  sync.update({ ...snapshot, updatedAt: Math.max(Date.now(), (ended.updatedAt ?? 0) + 1) });
  sync.resume();
  toast.error(settled === "conflict" ? "Not ended yet. Choose what to keep, then try again." : "Couldn't end it as a test. Check your signal and try again.", { id });
  return false;
}

/** Every test game in `live_games`, newest first. Throws on error. */
export async function fetchTestGames(client: SupabaseClient): Promise<TestGameRow[]> {
  const { data, error } = await client
    .from("live_games")
    .select("id, created_at, updated_at, state")
    .eq("state->meta->>test", "true")
    .order("updated_at", { ascending: false })
    .limit(200);
  if (error) throw error;
  type Row = { id: string; created_at: string; updated_at: string; state: unknown };
  return ((data ?? []) as Row[])
    .filter((r) => isLiveGameSnapshot(r.state))
    .map((r) => ({
      id: r.id,
      createdAt: r.created_at,
      updatedAt: r.updated_at,
      state: migrateLiveGameSnapshot(r.state as LiveGameSnapshot),
    }));
}

/**
 * Delete test games by id. The `meta.test` filter makes it impossible for
 * this to remove a real in-progress game. Returns how many rows went.
 */
export async function deleteTestGames(
  client: SupabaseClient,
  ids: string[],
): Promise<number> {
  if (ids.length === 0) return 0;
  const { data, error } = await client
    .from("live_games")
    .delete()
    .in("id", ids)
    .eq("state->meta->>test", "true")
    .select("id");
  if (error) throw error;
  await makeSureLoggedIn(client, data);
  notifyLiveGamesChanged();
  return (data ?? []).length;
}
