"use client";

// Read-only live feed of a running game, for players who aren't hosting.
//
// The host's live screen already autosaves the whole game to Supabase
// `live_games` (live-games-db.ts) a couple of seconds after every change.
// Spectators read that same row and follow it with Supabase Realtime
// (supabase/migrations/enable_live_games_realtime.sql). A slow poll is the
// fallback, so the page still works if Realtime is down, not enabled yet, or
// the phone dropped the socket while asleep.
//
// Access is enforced by RLS: any signed-in user can read `live_games`; only
// the admin can write. Nothing here writes.

import { useEffect, useState } from "react";
import type { RealtimeChannel, SupabaseClient } from "@supabase/supabase-js";
import { createSupabaseBrowserClient } from "./supabase/client";
import { createSharedLookup } from "./shared-lookup";
import {
  fetchActiveLiveGame,
  fetchLiveGame,
  type LiveGameRemoteRow,
} from "./live-games-db";
import { formatMoney } from "./money";
import { chipCount, chipsInPlay, stacksOf } from "./points-night";
import {
  isLiveGameSnapshot,
  migrateLiveGameSnapshot,
  type LiveGameSnapshot,
} from "./live-game-store";
import { isPointsNightSaved } from "./points-nights-db";

const TABLE = "live_games";

/** Poll interval while the Realtime channel is connected (belt and braces). */
const POLL_CONNECTED_MS = 60_000;
/** Poll interval while Realtime is unavailable. */
const POLL_FALLBACK_MS = 10_000;

export type SpectatorFeed =
  | { status: "loading" }
  | { status: "signed-out" }
  | { status: "error" }
  /** No live row and no finished game with this id. */
  | { status: "missing" }
  /** The host ended the game; it's in `games` now. */
  | { status: "ended" }
  | {
      status: "live";
      row: LiveGameRemoteRow;
      /** Realtime channel is subscribed (updates arrive instantly). */
      realtime: boolean;
      /** Wall-clock ms when this tab last heard from the server. */
      checkedAt: number;
    };

async function isFinished(client: SupabaseClient, gameId: string): Promise<boolean> {
  const { data, error } = await client.from("games").select("id").eq("id", gameId).maybeSingle();
  if (error) throw error;
  return !!data || !!(await isPointsNightSaved(client, gameId));
}

type RowPayload = {
  id?: string;
  state?: unknown;
  device_id?: string | null;
  updated_at?: string;
  version?: number;
};

function rowFromPayload(r: RowPayload): LiveGameRemoteRow | null {
  if (!r.id || !isLiveGameSnapshot(r.state) || !r.updated_at) return null;
  const ms = Date.parse(r.updated_at);
  const updatedAtMs = Number.isFinite(ms) ? ms : 0;
  return {
    id: r.id,
    deviceId: r.device_id ?? null,
    updatedAtMs,
    // Realtime sends every column on the row; `version` just won't be
    // there until the migration is applied (not yet) — default matches the
    // column's own DEFAULT 1, same as live-games-db.ts's metaFromRow.
    version: r.version ?? 1,
    state: { ...migrateLiveGameSnapshot(r.state), updatedAt: updatedAtMs },
  };
}

/**
 * Follow one live game read-only. Loads the row, subscribes to its changes,
 * and re-checks on focus, reconnect and a slow timer. SSR-safe: "loading"
 * until mounted.
 */
export function useLiveGameFeed(gameId: string): SpectatorFeed {
  const [feed, setFeed] = useState<SpectatorFeed>({ status: "loading" });

  useEffect(() => {
    if (!gameId) return;
    const client = createSupabaseBrowserClient();
    let cancelled = false;
    let realtime = false;
    let latest: LiveGameRemoteRow | null = null;
    let channel: RealtimeChannel | null = null;
    let pollTimer: ReturnType<typeof setTimeout> | null = null;
    let inFlight = false;

    const publish = (row: LiveGameRemoteRow) => {
      // The host called it a test, so it's over, but its row stays for them to look back at.
      if (row.state.meta?.testEndedAt) {
        latest = null;
        setFeed({ status: "missing" });
        return;
      }
      // Ignore out-of-order deliveries (poll answer landing after a newer
      // Realtime event).
      if (latest && row.updatedAtMs < latest.updatedAtMs) {
        setFeed({ status: "live", row: latest, realtime, checkedAt: Date.now() });
        return;
      }
      latest = row;
      setFeed({ status: "live", row, realtime, checkedAt: Date.now() });
    };

    const refresh = async () => {
      if (inFlight || cancelled) return;
      inFlight = true;
      try {
        const { data } = await client.auth.getSession();
        if (!data.session) {
          if (!cancelled) setFeed({ status: "signed-out" });
          return;
        }
        const row = await fetchLiveGame(client, gameId);
        if (cancelled) return;
        if (row) {
          publish(row);
          return;
        }
        latest = null;
        const done = await isFinished(client, gameId);
        if (!cancelled) setFeed({ status: done ? "ended" : "missing" });
      } catch (err) {
        console.warn("[live-spectator] refresh failed:", err);
        // Keep showing the last good board; only error out if we never had one.
        if (!cancelled && !latest) setFeed({ status: "error" });
      } finally {
        inFlight = false;
      }
    };

    const schedulePoll = () => {
      if (pollTimer) clearTimeout(pollTimer);
      if (cancelled) return;
      pollTimer = setTimeout(
        async () => {
          if (document.visibilityState === "visible") await refresh();
          schedulePoll();
        },
        realtime ? POLL_CONNECTED_MS : POLL_FALLBACK_MS,
      );
    };

    const subscribe = () => {
      channel = client
        .channel(`live-game-watch:${gameId}:${Math.random().toString(36).slice(2, 8)}`)
        .on(
          "postgres_changes",
          { event: "*", schema: "public", table: TABLE, filter: `id=eq.${gameId}` },
          (payload) => {
            if (cancelled) return;
            if (payload.eventType === "DELETE") {
              void refresh();
              return;
            }
            const row = rowFromPayload(payload.new as RowPayload);
            if (row) publish(row);
            else void refresh();
          },
        )
        .subscribe((status) => {
          if (cancelled) return;
          const next = status === "SUBSCRIBED";
          if (next === realtime) return;
          realtime = next;
          // Catch up on anything missed while the socket was down.
          if (next) void refresh();
          else if (latest) setFeed({ status: "live", row: latest, realtime, checkedAt: Date.now() });
          schedulePoll();
        });
    };

    const onVisible = () => {
      if (document.visibilityState === "visible") void refresh();
    };
    const onOnline = () => void refresh();

    void refresh();
    subscribe();
    schedulePoll();
    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("online", onOnline);
    const { data: auth } = client.auth.onAuthStateChange((event) => {
      if (event === "SIGNED_IN" || event === "SIGNED_OUT") void refresh();
    });

    return () => {
      cancelled = true;
      if (pollTimer) clearTimeout(pollTimer);
      if (channel) void client.removeChannel(channel);
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("online", onOnline);
      auth.subscription.unsubscribe();
    };
  }, [gameId]);

  return feed;
}

const watchableGame = createSharedLookup<string | null>(null, (set) => {
  const client = createSupabaseBrowserClient();

  const refresh = async () => {
    const { data } = await client.auth.getSession().catch(() => ({ data: { session: null } }));
    if (!data.session) {
      set(null);
      return;
    }
    const game = await fetchActiveLiveGame(client);
    set(game?.id ?? null);
  };

  void refresh();
  const channel = client
    .channel(`live-games-list:${Math.random().toString(36).slice(2, 8)}`)
    .on("postgres_changes", { event: "INSERT", schema: "public", table: TABLE }, () => void refresh())
    .on("postgres_changes", { event: "DELETE", schema: "public", table: TABLE }, () => void refresh())
    .subscribe();
  const timer = setInterval(() => {
    if (document.visibilityState === "visible") void refresh();
  }, 3 * 60_000);
  const onVisible = () => {
    if (document.visibilityState === "visible") void refresh();
  };
  document.addEventListener("visibilitychange", onVisible);
  const { data: auth } = client.auth.onAuthStateChange((event) => {
    if (event === "SIGNED_IN" || event === "SIGNED_OUT") void refresh();
  });

  return () => {
    clearInterval(timer);
    void client.removeChannel(channel);
    document.removeEventListener("visibilitychange", onVisible);
    auth.subscription.unsubscribe();
  };
});

/**
 * Id of the game that's running right now, for any signed-in player (the
 * admin-only `useResumableLiveGameId` is for resuming as host). Refreshes
 * when a live row appears or disappears, on focus, and every few minutes.
 * Shared: however many components ask, there's one lookup and one live
 * connection. SSR-safe: null until mounted.
 */
export function useWatchableLiveGameId(): string | null {
  return watchableGame.use();
}

// =========================================================================
// Derived view of a snapshot
// =========================================================================

export type SpectatorPlayer = {
  name: string;
  avatarUrl?: string;
  buyIn: number;
  rebuys: number;
  status: "in" | "busted" | "cashed-out";
  cashOut: number | null;
};

export type SpectatorSummary = {
  players: SpectatorPlayer[];
  inCount: number;
  pot: number;
  rebuys: number;
  busts: number;
  startedAtMs: number | null;
};

/** How to write an amount at this table: pounds, or plain chips on a points night. */
export function amountWords(s: LiveGameSnapshot): (n: number) => string {
  return s.points ? chipCount : (n) => formatMoney(n);
}

/** How to write a blind: pounds, or plain chips when the night's played in chips. */
export function blindWords(s: LiveGameSnapshot): (n: number) => string {
  return s.tournament ? chipCount : amountWords(s);
}

export function summarizeSnapshot(s: LiveGameSnapshot): SpectatorSummary {
  const rebuysBy = new Map<string, number>();
  // A rebuy the host removed from the log afterwards (an "undo" event that
  // reverses it outright) no longer counts.
  const removed = new Set(
    s.events.filter((e) => e.type === "undo" && e.reverts !== undefined && e.delta === undefined).map((e) => e.reverts),
  );
  for (const e of s.events) {
    if (e.type === "rebuy" && e.player && !removed.has(e.id)) rebuysBy.set(e.player, (rebuysBy.get(e.player) ?? 0) + 1);
  }
  const players: SpectatorPlayer[] = s.players.map((p) => ({
    name: p.name,
    avatarUrl: p.avatar_url,
    // The chips they've had, on a points night.
    buyIn: s.points ? stacksOf(s.points, p.name) * s.points.chips : p.buyIn,
    rebuys: rebuysBy.get(p.name) ?? 0,
    cashOut: p.cashOut,
    status: p.cashOut === null ? "in" : p.cashOut === 0 ? "busted" : "cashed-out",
  }));
  // Still playing first (biggest investment on top), then cashed out, then busted.
  const rank = { in: 0, "cashed-out": 1, busted: 2 } as const;
  players.sort((a, b) => rank[a.status] - rank[b.status] || b.buyIn - a.buyIn);
  const start = s.events.find((e) => e.type === "start");
  const startMs = start ? Date.parse(start.ts) : NaN;
  return {
    players,
    inCount: players.filter((p) => p.status === "in").length,
    pot: s.points ? chipsInPlay(s.points, s.players.map((p) => p.name)) : s.players.reduce((sum, p) => sum + p.buyIn, 0),
    rebuys: players.reduce((sum, p) => sum + p.rebuys, 0),
    busts: players.filter((p) => p.status === "busted").length,
    startedAtMs: Number.isFinite(startMs) ? startMs : null,
  };
}

/**
 * Seconds left on the blind clock as of `nowMs`. A running clock counts
 * down from the host's `endsAt`; a paused one (or a snapshot from a build
 * that doesn't send `endsAt`) shows the saved position.
 */
export function spectatorTimeLeft(s: LiveGameSnapshot, nowMs: number): {
  seconds: number;
  running: boolean;
} {
  const endsAt = s.timer.endsAt;
  if (typeof endsAt === "number" && Number.isFinite(endsAt)) {
    return { seconds: Math.max(0, Math.round((endsAt - nowMs) / 1000)), running: true };
  }
  return { seconds: Math.max(0, Math.round(s.timer.timeLeft)), running: false };
}
