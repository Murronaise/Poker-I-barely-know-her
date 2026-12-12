// "I've paid" claims. A player who owes the admin for a game records a
// pending claim; the admin confirms it (which ticks the game_settlements row,
// same as "Mark Paid") or rejects it.
//
// Schema + RLS: supabase/migrations/create_payment_claims.sql.
//
// Read helpers take any Supabase client and fail safe (empty result) when the
// table is missing or RLS hides rows, so pages keep rendering before the
// migration is applied. Writes go through /api/payments/claims so the server
// can work out the amount and send the push notifications.

import type { SupabaseClient } from "@supabase/supabase-js";
import { escapeIlike } from "@/lib/sql-escape";

const TABLE = "payment_claims";
const COLUMNS =
  "id, game_id, player_key, player_name, amount_pence, claimed_by, status, created_at, resolved_at";

export type PaymentClaimStatus = "pending" | "confirmed" | "rejected";

export type PaymentClaim = {
  id: string;
  gameId: string;
  /** Lower-cased roster name — matches game_settlements.player_key. */
  playerKey: string;
  playerName: string;
  amountPence: number;
  claimedBy: string;
  status: PaymentClaimStatus;
  createdAt: string;
  resolvedAt: string | null;
};

type ClaimRow = {
  id: string;
  game_id: string;
  player_key: string;
  player_name: string;
  amount_pence: number;
  claimed_by: string;
  status: PaymentClaimStatus;
  created_at: string;
  resolved_at: string | null;
};

export function rowToClaim(row: ClaimRow): PaymentClaim {
  return {
    id: row.id,
    gameId: row.game_id,
    playerKey: row.player_key,
    playerName: row.player_name,
    amountPence: row.amount_pence,
    claimedBy: row.claimed_by,
    status: row.status,
    createdAt: row.created_at,
    resolvedAt: row.resolved_at,
  };
}

export const PAYMENT_CLAIM_COLUMNS = COLUMNS;

/** Pending claims for one game the caller can see (own, or all for admins). */
export async function fetchPendingClaimsForGame(
  client: SupabaseClient,
  gameId: string,
): Promise<PaymentClaim[]> {
  try {
    const { data, error } = await client
      .from(TABLE)
      .select(COLUMNS)
      .eq("game_id", gameId)
      .eq("status", "pending");
    if (error || !data) return [];
    return (data as ClaimRow[]).map(rowToClaim);
  } catch {
    return [];
  }
}

/** Every pending claim the caller can see, oldest first. */
export async function fetchPendingClaims(client: SupabaseClient): Promise<PaymentClaim[]> {
  try {
    const { data, error } = await client
      .from(TABLE)
      .select(COLUMNS)
      .eq("status", "pending")
      .order("created_at", { ascending: true });
    if (error || !data) return [];
    return (data as ClaimRow[]).map(rowToClaim);
  } catch {
    return [];
  }
}

/**
 * game_id → set of player keys with a pending claim. Used by the reminder
 * cron and the admin reminder push. Pass `throwOnError` there: an empty map
 * from a failed read would make people who already claimed look unpaid.
 */
export async function loadPendingClaimKeys(
  client: SupabaseClient,
  options?: { throwOnError?: boolean },
): Promise<Map<string, Set<string>>> {
  const strict = options?.throwOnError === true;
  const out = new Map<string, Set<string>>();
  try {
    const { data, error } = await client
      .from(TABLE)
      .select("game_id, player_key")
      .eq("status", "pending");
    if (error) {
      if (strict) throw new Error(`payment claims read: ${error.message}`);
      return out;
    }
    if (!data) return out;
    (data as { game_id: string; player_key: string }[]).forEach((r) => {
      if (!out.has(r.game_id)) out.set(r.game_id, new Set());
      out.get(r.game_id)!.add(r.player_key);
    });
  } catch (err) {
    if (strict) throw err;
    // Table missing — nothing pending.
  }
  return out;
}

/**
 * The roster keys that belong to an account: its player_name, plus every
 * alias whose canonical name is that player_name. Lower-cased. Empty when the
 * account has no player name.
 */
export async function accountPlayerKeys(
  client: SupabaseClient,
  userId: string,
): Promise<{ playerName: string | null; keys: string[] }> {
  try {
    const { data: profile } = await client
      .from("users")
      .select("player_name")
      .eq("user_id", userId)
      .maybeSingle();
    const playerName = (profile?.player_name as string | null | undefined)?.trim() || null;
    if (!playerName) return { playerName: null, keys: [] };
    const keys = new Set<string>([playerName.toLowerCase()]);
    const { data: aliases } = await client
      .from("player_aliases")
      .select("alias_lower, canonical_name")
      .ilike("canonical_name", escapeIlike(playerName));
    ((aliases ?? []) as { alias_lower: string; canonical_name: string }[]).forEach((a) => {
      if (a.canonical_name.toLowerCase() === playerName.toLowerCase()) {
        keys.add(a.alias_lower.trim().toLowerCase());
      }
    });
    return { playerName, keys: Array.from(keys) };
  } catch {
    return { playerName: null, keys: [] };
  }
}

// ---- Browser-side calls to the API ------------------------------------------

type ApiResult<T> = { ok: true } & T;

async function callApi<T>(url: string, init: RequestInit): Promise<ApiResult<T>> {
  const res = await fetch(url, {
    ...init,
    headers: { "Content-Type": "application/json", ...(init.headers ?? {}) },
  });
  const body = (await res.json().catch(() => null)) as
    | ({ ok: boolean; error?: string } & T)
    | null;
  if (!res.ok || !body?.ok) {
    throw new Error(body?.error || `Request failed (${res.status})`);
  }
  return body as ApiResult<T>;
}

/** Record "I've paid" for the signed-in player on a game. */
export function submitPaymentClaim(gameId: string, playerName?: string) {
  return callApi<{ claim: PaymentClaim }>("/api/payments/claims", {
    method: "POST",
    body: JSON.stringify({ gameId, playerName }),
  });
}

/** Admin: confirm or reject a pending claim. */
export function resolvePaymentClaim(claimId: string, action: "confirm" | "reject") {
  return callApi<{ claim: PaymentClaim; gameFullySettled: boolean }>(
    `/api/payments/claims/${encodeURIComponent(claimId)}`,
    { method: "PATCH", body: JSON.stringify({ action }) },
  );
}

/** Claimant: withdraw a pending claim (e.g. tapped by mistake). */
export function withdrawPaymentClaim(claimId: string) {
  return callApi<Record<string, never>>(
    `/api/payments/claims/${encodeURIComponent(claimId)}`,
    { method: "DELETE" },
  );
}
