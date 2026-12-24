// Supabase-backed settlement state. Replaces the previous localStorage-only
// implementation so non-admin players can also see who's been marked paid.
//
// Reads run on the server (history page) using the anon key — RLS allows
// SELECT for everyone. Writes happen client-side from the admin's settle
// button; RLS rejects non-admins even if the UI guard is bypassed.

import { askSite } from "@/lib/groups/ask-site";
import type { SupabaseClient } from "@supabase/supabase-js";
import { createSupabaseBrowserClient } from "./supabase/client";
import { refreshSharedDataSafely } from "./refresh-shared-data";
import { recordAudit } from "./audit-log";
import { makeSureGone } from "./really-gone";

const TABLE = "game_settlements";

/**
 * Per-row metadata for a settled payment — used to render "paid 2 days ago
 * by Toby" subtitles next to each tick. `settledByName` is resolved from
 * the joined users row (case-insensitive `users.player_name`) when
 * available; null for tickers without a matching profile row.
 */
export type SettlementRecord = {
  playerKey: string;
  settledAt: string;
  settledByName: string | null;
  /**
   * B3 full fix: the signed pence amount (ledger.ts convention) that was
   * true at the moment this tick was made — null for a tick made before
   * this column existed, or while the migration that adds it
   * (`20261214_game_settlements_amount.sql`) hasn't been applied yet.
   */
  settledAmountPence: number | null;
};

/**
 * True when the error means the `settled_amount_pence` column hasn't been
 * added yet (migration not applied): Postgres reports 42703 (undefined
 * column) naming it. Anything else is a real failure and must not fall
 * back — same pattern as games-db.ts's isMissingChipDiscrepancyColumn.
 */
function isMissingSettledAmountColumn(
  error: { code?: string | null; message?: string | null } | null | undefined,
): boolean {
  return error?.code === "42703" && !!error.message?.includes("settled_amount_pence");
}

/** This game's paid ticks and the amount each covered, ready for computeLedger. */
export async function fetchSettledPlayers(
  client: SupabaseClient,
  gameId: string,
  options?: { throwOnError?: boolean },
): Promise<Map<string, number | null>> {
  const records = await fetchSettlementRecords(client, gameId, options);
  return new Map([...records].map(([key, r]) => [key, r.settledAmountPence]));
}

/**
 * Bring an existing tick up to date after the game was edited and the
 * difference paid. Only touches the tick if it still covers `fromPence`, so a
 * double tap can't apply twice: false means someone else got there first.
 * Needs the service client (no UPDATE policy); check admin before calling.
 */
export async function restateSettlement(
  service: SupabaseClient,
  row: { gameId: string; playerKey: string; fromPence: number; toPence: number; userId: string },
): Promise<boolean> {
  const { data, error } = await service
    .from(TABLE)
    .update({
      settled_amount_pence: row.toPence,
      settled_at: new Date().toISOString(),
      settled_by: row.userId,
    })
    .eq("game_id", row.gameId)
    .eq("player_key", row.playerKey)
    .eq("settled_amount_pence", row.fromPence)
    .select("player_key");
  if (error) throw new Error(error.message);
  return (data ?? []).length > 0;
}

/**
 * Richer fetch returning a map of player_key → settlement metadata, so the
 * UI can render "paid {time} by {admin}" badges alongside the tick. Falls
 * back to an empty map on RLS rejection / missing table, unless
 * `throwOnError` is set (server jobs that must not treat a failed read as
 * "nobody paid").
 */
export async function fetchSettlementRecords(
  client: SupabaseClient,
  gameId: string,
  options?: { throwOnError?: boolean },
): Promise<Map<string, SettlementRecord>> {
  const strict = options?.throwOnError === true;
  const out = new Map<string, SettlementRecord>();
  // Embed the joined user row's player_name when available so we can label
  // the tick with who marked it. Supabase resolves this via the
  // `settled_by` FK to auth.users; the public.users row is joined manually
  // since there's no FK between the two.
  type Row = {
    player_key: string;
    settled_at: string;
    settled_by: string | null;
    settled_amount_pence?: number | null;
  };
  try {
    let data: Row[] | null;
    let error: { code?: string | null; message?: string | null } | null;
    let hasAmountColumn = true;
    ({ data, error } = await client
      .from(TABLE)
      .select("player_key, settled_at, settled_by, settled_amount_pence")
      .eq("game_id", gameId));
    if (error && isMissingSettledAmountColumn(error)) {
      // Migration not applied yet on this environment — fall back to the
      // base columns so the read still succeeds; every record's
      // settledAmountPence comes back null, which the display logic treats
      // as "nothing to compare" (plain "Paid", never a fabricated warning).
      hasAmountColumn = false;
      ({ data, error } = await client
        .from(TABLE)
        .select("player_key, settled_at, settled_by")
        .eq("game_id", gameId));
    }
    if (error) {
      if (strict) throw new Error(`settlements read: ${error.message}`);
      return out;
    }
    if (!data) return out;

    // Bulk-resolve the user_ids → player_name in a second round trip so we
    // don't trigger a slow N+1 of per-row joins on a fresh deploy where
    // PostgREST's auto-join isn't configured.
    const userIds = Array.from(
      new Set(
        data
          .map((r: { settled_by: string | null }) => r.settled_by)
          .filter((id): id is string => Boolean(id)),
      ),
    );
    const nameById = new Map<string, string>();
    if (userIds.length > 0) {
      const { data: users } = await client
        .from("user_directory")
        .select("user_id, player_name")
        .in("user_id", userIds);
      (users ?? []).forEach((u: { user_id: string; player_name: string }) => {
        nameById.set(u.user_id, u.player_name);
      });
    }

    data.forEach((row: {
      player_key: string;
      settled_at: string;
      settled_by: string | null;
      settled_amount_pence?: number | null;
    }) => {
      out.set(row.player_key, {
        playerKey: row.player_key,
        settledAt: row.settled_at,
        settledByName: row.settled_by ? (nameById.get(row.settled_by) ?? null) : null,
        settledAmountPence: hasAmountColumn ? (row.settled_amount_pence ?? null) : null,
      });
    });
  } catch (err) {
    if (strict) throw err;
    // Table missing or RLS rejection — treat as nothing-settled, which is
    // the safe failure mode for display-only read paths.
  }
  return out;
}

/**
 * Toggle a player's settled status. Returns the new boolean (true = settled).
 *
 * Uses the SSR-aware browser client so the request carries the admin's auth
 * cookie. The plain `supabase` client reads its session from localStorage,
 * which is empty under our cookie-based auth setup — using it here would
 * send the request unauthenticated and trip a 401 from RLS.
 */
export async function togglePlayerSettledDb(
  gameId: string,
  playerName: string,
  currentlySettled: boolean,
): Promise<boolean> {
  const sb = createSupabaseBrowserClient();
  const playerKey = playerName.toLowerCase();
  if (currentlySettled) {
    // Return the removed row so the audit entry can say when it was ticked
    // and by whom.
    const { data: removed, error } = await sb
      .from(TABLE)
      .delete()
      .eq("game_id", gameId)
      .eq("player_key", playerKey)
      .select("settled_at, settled_by");
    if (error) throw error;
    await makeSureGone(removed, () => sb.from(TABLE).select("player_key").eq("game_id", gameId).eq("player_key", playerKey));
    await refreshSharedDataSafely();
    const was = removed?.[0] as { settled_at?: string; settled_by?: string | null } | undefined;
    await recordAudit("settlement", gameId, "unmark", {
      player: playerName,
      playerKey,
      previouslyMarkedAt: was?.settled_at ?? null,
      previouslyMarkedBy: was?.settled_by ?? null,
    });
    return false;
  }
  // B3 full fix: marking paid goes through a server route instead of a
  // direct client insert, so the amount this tick covers is computed from
  // the authoritative game data server-side — never trusted from the
  // client. See /api/settlements/mark-paid and settlement-amount.ts. The
  // route also writes the audit entry (it already has the actor and the
  // amount to hand), so this path doesn't call recordAudit itself.
  const res = await askSite("/api/settlements/mark-paid", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ gameId, playerName }),
  });
  if (!res.ok) {
    const detail = (await res.json().catch(() => null)) as { error?: string } | null;
    throw new Error(detail?.error ?? "Couldn't mark as paid — please try again.");
  }
  await refreshSharedDataSafely();
  return true;
}

/**
 * Fire-and-forget: ask the server to send the "Results are in" push for a
 * game that has just become fully settled. Never throws and never blocks
 * the settle flow. The server re-checks that the caller is an admin and the
 * game really is settled, and only ever sends once per game.
 */
export function notifyGameSettled(gameId: string): void {
  if (typeof window === "undefined") return;
  try {
    void askSite("/api/push/game-settled", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ gameId }),
      // Let the request finish even if the admin navigates away straight after
      // the last tick.
      keepalive: true,
    })
      .then(async (res) => {
        if (res.ok) return;
        const detail = (await res.json().catch(() => null)) as { error?: string } | null;
        console.warn("[settlement] results push not sent", res.status, detail?.error ?? "");
      })
      .catch((err) => {
        console.warn("[settlement] results push request failed", err);
      });
  } catch (err) {
    console.warn("[settlement] results push request failed", err);
  }
}

/** Wipe every per-player tick for a game. Admin-only via RLS. */
export async function clearGameSettlementDb(gameId: string): Promise<void> {
  const sb = createSupabaseBrowserClient();
  const { data: removed, error } = await sb
    .from(TABLE)
    .delete()
    .eq("game_id", gameId)
    .select("player_name");
  if (error) throw error;
  await makeSureGone(removed, () => sb.from(TABLE).select("player_key").eq("game_id", gameId));
  await refreshSharedDataSafely();
  const players = (removed ?? []).map((r: { player_name: string }) => r.player_name);
  await recordAudit("settlement", gameId, "reset", { players, count: players.length });
}
