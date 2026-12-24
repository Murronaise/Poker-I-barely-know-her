"use client";

// Data access + Realtime for chip_count_requests (see
// supabase/migrations/20261214_chip_count_requests.sql). Mirrors the
// live-spectator.ts pattern: a postgres_changes subscription with a
// visibility-gated polling fallback, and a `realtime` flag the UI can show.
//
// Until the migration is applied, the table doesn't exist — every function
// here fails soft (empty list / null / false), the same PGRST205-style
// pattern game-events-db.ts and test-games.ts already use, so this feature
// simply doesn't appear rather than crashing the watch or live pages.

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { SupabaseClient } from "@supabase/supabase-js";
import { createSupabaseBrowserClient } from "./supabase/client";
import type { ChipDenom } from "./chip-count";
import type { ChipCountRequestKind, ChipCountRequestStatus, ChipRequestClaim } from "./chip-requests";

const TABLE = "chip_count_requests";
const POLL_CONNECTED_MS = 60_000;
const POLL_FALLBACK_MS = 10_000;

export type ChipCountRequestRow = {
  id: string;
  gameId: string;
  userId: string;
  playerName: string;
  kind: ChipCountRequestKind;
  chipSet: ChipDenom[];
  claimed: ChipRequestClaim;
  claimedTotalPence: number;
  status: ChipCountRequestStatus;
  resolved: ChipRequestClaim | null;
  resolvedTotalPence: number | null;
  createdAt: string;
  resolvedAt: string | null;
  resolvedBy: string | null;
};

type RawRow = {
  id: string;
  game_id: string;
  user_id: string;
  player_name: string;
  kind: string;
  chip_set: unknown;
  claimed: unknown;
  claimed_total_pence: number;
  status: string;
  resolved: unknown;
  resolved_total_pence: number | null;
  created_at: string;
  resolved_at: string | null;
  resolved_by: string | null;
};

const COLUMNS =
  "id, game_id, user_id, player_name, kind, chip_set, claimed, claimed_total_pence, status, resolved, resolved_total_pence, created_at, resolved_at, resolved_by";

function fromRaw(r: RawRow): ChipCountRequestRow {
  return {
    id: r.id,
    gameId: r.game_id,
    userId: r.user_id,
    playerName: r.player_name,
    kind: r.kind as ChipCountRequestKind,
    chipSet: Array.isArray(r.chip_set) ? (r.chip_set as ChipDenom[]) : [],
    claimed: r.claimed as ChipRequestClaim,
    claimedTotalPence: r.claimed_total_pence,
    status: r.status as ChipCountRequestStatus,
    resolved: (r.resolved as ChipRequestClaim | null) ?? null,
    resolvedTotalPence: r.resolved_total_pence,
    createdAt: r.created_at,
    resolvedAt: r.resolved_at,
    resolvedBy: r.resolved_by,
  };
}

/** True if the error looks like "the table/column doesn't exist yet" (migration not applied). */
function isMissingRelation(error: { code?: string; message?: string } | null): boolean {
  if (!error) return false;
  return error.code === "PGRST205" || error.code === "42P01" || /relation .* does not exist/i.test(error.message ?? "");
}

export async function submitFinalCountRequest(
  client: SupabaseClient,
  args: { gameId: string; playerName: string; chipSet: ChipDenom[]; counts: Record<string, number>; totalPence: number },
): Promise<{ ok: true } | { ok: false; error: string }> {
  const { error } = await client.from(TABLE).insert({
    game_id: args.gameId,
    player_name: args.playerName,
    kind: "final_count",
    chip_set: args.chipSet,
    claimed: { counts: args.counts },
    claimed_total_pence: args.totalPence,
  });
  if (error) return { ok: false, error: error.message };
  return { ok: true };
}

export async function submitExchangeRequest(
  client: SupabaseClient,
  args: {
    gameId: string;
    playerName: string;
    chipSet: ChipDenom[];
    giving: Record<string, number>;
    receiving: Record<string, number>;
    totalPence: number;
  },
): Promise<{ ok: true } | { ok: false; error: string }> {
  const { error } = await client.from(TABLE).insert({
    game_id: args.gameId,
    player_name: args.playerName,
    kind: "exchange",
    chip_set: args.chipSet,
    claimed: { giving: args.giving, receiving: args.receiving },
    claimed_total_pence: args.totalPence,
  });
  if (error) return { ok: false, error: error.message };
  return { ok: true };
}

export async function submitRebuyRequest(
  client: SupabaseClient,
  args: { gameId: string; playerName: string; amountPence: number },
): Promise<{ ok: true } | { ok: false; error: string }> {
  const { error } = await client.from(TABLE).insert({
    game_id: args.gameId,
    player_name: args.playerName,
    kind: "rebuy",
    chip_set: [],
    claimed: { amount: args.amountPence },
    claimed_total_pence: args.amountPence,
  });
  if (error) return { ok: false, error: error.message };
  return { ok: true };
}

/** Withdraw your own still-pending request. Already answered counts as fine; false only if it didn't get through. */
export async function cancelChipCountRequest(client: SupabaseClient, id: string): Promise<boolean> {
  const { error } = await client.from(TABLE).update({ status: "cancelled" }).eq("id", id).eq("status", "pending");
  if (error) console.error("[chip-requests] cancel failed:", error.message);
  return !error;
}

/**
 * The "still pending" filter matches nothing when the player cancelled it or
 * another host got there first. That isn't a database error, so it has to be
 * spotted by the missing row: treating it as success would apply the chips twice.
 */
function updateOutcome(
  data: unknown[] | null,
  error: { message: string } | null,
): { ok: true } | { ok: false; error: string } {
  if (error) {
    console.error("[chip-requests] update failed:", error.message);
    return { ok: false, error: "Check your signal and try again." };
  }
  if (!data || data.length === 0) {
    return { ok: false, error: "They took it back, or it's already been done." };
  }
  return { ok: true };
}

/**
 * Host-only: confirm a pending request, recording what the host actually
 * counted. `resolvedBy` is the host's own auth uid (fetched by the caller) —
 * RLS already restricts this update to an admin session either way.
 */
export async function confirmChipCountRequest(
  client: SupabaseClient,
  args: { id: string; resolved: ChipRequestClaim; resolvedTotalPence: number; resolvedBy: string },
): Promise<{ ok: true } | { ok: false; error: string }> {
  const { data, error } = await client
    .from(TABLE)
    .update({
      status: "confirmed",
      resolved: args.resolved,
      resolved_total_pence: args.resolvedTotalPence,
      resolved_at: new Date().toISOString(),
      resolved_by: args.resolvedBy,
    })
    .eq("id", args.id)
    .eq("status", "pending")
    .select("id");
  return updateOutcome(data, error);
}

/** Host-only: decline a pending request. The player just sees "recount and resend". */
export async function rejectChipCountRequest(
  client: SupabaseClient,
  args: { id: string; resolved: ChipRequestClaim; resolvedTotalPence: number; resolvedBy: string },
): Promise<{ ok: true } | { ok: false; error: string }> {
  const { data, error } = await client
    .from(TABLE)
    .update({
      status: "rejected",
      resolved: args.resolved,
      resolved_total_pence: args.resolvedTotalPence,
      resolved_at: new Date().toISOString(),
      resolved_by: args.resolvedBy,
    })
    .eq("id", args.id)
    .eq("status", "pending")
    .select("id");
  return updateOutcome(data, error);
}

/**
 * Host-only "past miscounts" signal: how many of this player's OWN past
 * requests (any game) were declined. Derived live from history every call —
 * no separate counter column to drift out of sync. Fails soft to 0.
 */
export async function fetchDeclinedCount(client: SupabaseClient, userId: string): Promise<number> {
  try {
    const { count, error } = await client
      .from(TABLE)
      .select("id", { count: "exact", head: true })
      .eq("user_id", userId)
      .eq("status", "rejected")
      // Being told "not now" to a rebuy isn't a miscount.
      .neq("kind", "rebuy");
    if (error) return 0;
    return count ?? 0;
  } catch {
    return 0;
  }
}

// =========================================================================
// Realtime hooks — mirrors useLiveGameFeed's channel + poll-fallback shape.
// =========================================================================

/** Shared channel/poll plumbing. Calls `refresh` on connect, on any row
 * change for this game, on reconnect/visibility/focus, and on a timer whose
 * interval depends on whether the socket is actually connected. */
function useGameRowsSubscription(gameId: string, refresh: () => void): boolean {
  const [realtime, setRealtime] = useState(false);
  const refreshRef = useRef(refresh);
  useEffect(() => {
    refreshRef.current = refresh;
  });

  useEffect(() => {
    if (!gameId) return;
    let cancelled = false;
    let realtimeOn = false;
    let pollTimer: ReturnType<typeof setTimeout> | null = null;
    const client = createSupabaseBrowserClient();

    const schedulePoll = () => {
      if (pollTimer) clearTimeout(pollTimer);
      pollTimer = setTimeout(() => {
        if (!cancelled && document.visibilityState === "visible") refreshRef.current();
        schedulePoll();
      }, realtimeOn ? POLL_CONNECTED_MS : POLL_FALLBACK_MS);
    };

    const channel = client
      .channel(`chip-requests:${gameId}:${Math.random().toString(36).slice(2, 8)}`)
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: TABLE, filter: `game_id=eq.${gameId}` },
        () => {
          if (!cancelled) refreshRef.current();
        },
      )
      .subscribe((status) => {
        if (cancelled) return;
        const next = status === "SUBSCRIBED";
        if (next === realtimeOn) return;
        realtimeOn = next;
        setRealtime(next);
        if (next) refreshRef.current();
        schedulePoll();
      });

    refreshRef.current();
    schedulePoll();

    const onVisible = () => {
      if (document.visibilityState === "visible") refreshRef.current();
    };
    const onOnline = () => refreshRef.current();
    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("online", onOnline);

    return () => {
      cancelled = true;
      if (pollTimer) clearTimeout(pollTimer);
      void client.removeChannel(channel);
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("online", onOnline);
    };
  }, [gameId]);

  return realtime;
}

/** Host side: every pending request for this game, newest first. */
export function usePendingChipRequests(gameId: string): {
  requests: ChipCountRequestRow[];
  realtime: boolean;
  /** This one's been answered here: drop it now, rather than at the next refresh. */
  answered: (id: string) => void;
} {
  const [requests, setRequests] = useState<ChipCountRequestRow[]>([]);
  const [gone, setGone] = useState<readonly string[]>([]);

  const refresh = () => {
    void (async () => {
      const client = createSupabaseBrowserClient();
      const { data, error } = await client
        .from(TABLE)
        .select(COLUMNS)
        .eq("game_id", gameId)
        .eq("status", "pending")
        .order("created_at", { ascending: true });
      if (error) {
        if (!isMissingRelation(error)) console.error("[chip-requests] fetch pending failed:", error.message);
        // Keep what's there: a moment without signal mustn't shut a count half way through.
        return;
      }
      setRequests(((data ?? []) as RawRow[]).map(fromRaw));
    })();
  };

  const realtime = useGameRowsSubscription(gameId, refresh);
  const answered = useCallback((id: string) => setGone((ids) => [...ids, id]), []);
  const left = useMemo(() => (gone.length > 0 ? requests.filter((r) => !gone.includes(r.id)) : requests), [requests, gone]);
  return { requests: left, realtime, answered };
}

/** Player side: my own active (pending) request for this game, if any. */
export function useMyChipRequest(
  gameId: string,
  userId: string | null,
): { request: ChipCountRequestRow | null; realtime: boolean; refresh: () => Promise<void> } {
  const [request, setRequest] = useState<ChipCountRequestRow | null>(null);
  const userIdRef = useRef(userId);
  useEffect(() => {
    userIdRef.current = userId;
  });

  const refresh = async () => {
    const uid = userIdRef.current;
    if (!uid) {
      setRequest(null);
      return;
    }
    const client = createSupabaseBrowserClient();
    const { data, error } = await client
      .from(TABLE)
      .select(COLUMNS)
      .eq("game_id", gameId)
      .eq("user_id", uid)
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle();
    if (error) {
      if (!isMissingRelation(error)) console.error("[chip-requests] fetch mine failed:", error.message);
      // Keep what's there: back to an empty form, and they'd send it twice.
      return;
    }
    setRequest(data ? fromRaw(data as RawRow) : null);
  };

  // Not until we know who's asking: a look before then finds nothing, and the next could be a minute off.
  const realtime = useGameRowsSubscription(userId ? gameId : "", () => void refresh());
  return { request, realtime, refresh };
}
