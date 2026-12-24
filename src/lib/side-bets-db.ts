// Roadmap item R6: informal side-bets for the night ("first to bust buys
// pizza"). Free text only, no money, no odds.
//
// Backed by `game_side_bets` (supabase/migrations/20261215_game_side_bets.sql,
// STATUS: NOT YET APPLIED). Until that migration is applied the table doesn't
// exist, so the read here fails soft to an empty list (the card just doesn't
// show) instead of breaking the history or watch page.
//
// Reads run from either side (server for the history page, browser for the
// live watch page); writes run in the browser and are gated by RLS (anyone
// signed in may propose; only the host may resolve or delete). The UI hides
// the host controls from everyone else as well, but RLS is the real guard.

import type { SupabaseClient } from "@supabase/supabase-js";
import { createSupabaseBrowserClient } from "./supabase/client";
import { makeSureGone } from "./really-gone";

const TABLE = "game_side_bets";

export const SIDE_BET_MIN = 3;
export const SIDE_BET_MAX = 140;

export type SideBet = {
  id: string;
  gameId: string;
  description: string;
  proposedByName: string;
  createdAt: string;
  /** Set once resolved. `null` winner with a resolvedAt = "no winner / void". */
  winnerName: string | null;
  resolvedAt: string | null;
};

type Row = {
  id: string;
  game_id: string;
  description: string;
  proposed_by_name: string;
  created_at: string;
  winner_name: string | null;
  resolved_at: string | null;
};

const SELECT = "id, game_id, description, proposed_by_name, created_at, winner_name, resolved_at";

const fromRow = (r: Row): SideBet => ({
  id: r.id,
  gameId: r.game_id,
  description: r.description,
  proposedByName: r.proposed_by_name,
  createdAt: r.created_at,
  winnerName: r.winner_name,
  resolvedAt: r.resolved_at,
});

/**
 * Tidy what a player typed: collapse runs of whitespace, trim, and check the
 * length. Returns the cleaned text, or an error message in plain English.
 */
export function cleanSideBetText(raw: string): { ok: true; text: string } | { ok: false; error: string } {
  const text = raw.replace(/\s+/g, " ").trim();
  if (text.length < SIDE_BET_MIN) return { ok: false, error: "Give the bet a few words." };
  if (text.length > SIDE_BET_MAX) return { ok: false, error: `Keep it under ${SIDE_BET_MAX} characters.` };
  return { ok: true, text };
}

/** Bets still waiting for a result first (oldest first), then the settled ones. */
export function sortSideBets(bets: SideBet[]): SideBet[] {
  return [...bets].sort((a, b) => {
    const ar = a.resolvedAt ? 1 : 0;
    const br = b.resolvedAt ? 1 : 0;
    if (ar !== br) return ar - br;
    return a.createdAt.localeCompare(b.createdAt);
  });
}

/** Never throws: `[]` when the table doesn't exist yet or the query fails. */
export async function fetchSideBets(client: SupabaseClient, gameId: string): Promise<SideBet[]> {
  try {
    const { data, error } = await client
      .from(TABLE)
      .select(SELECT)
      .eq("game_id", gameId)
      .order("created_at", { ascending: true });
    if (error || !data) return [];
    return (data as Row[]).map(fromRow);
  } catch {
    return [];
  }
}

/** Propose a bet as the signed-in player. Throws on failure (the UI toasts it). */
export async function addSideBet(
  gameId: string,
  description: string,
  proposedByName: string,
): Promise<SideBet> {
  const cleaned = cleanSideBetText(description);
  if (!cleaned.ok) throw new Error(cleaned.error);
  const sb = createSupabaseBrowserClient();
  const { data: { user } } = await sb.auth.getUser();
  if (!user) throw new Error("Log in to add a bet.");
  const { data, error } = await sb
    .from(TABLE)
    .insert({
      game_id: gameId,
      description: cleaned.text,
      proposed_by: user.id,
      proposed_by_name: proposedByName,
    })
    .select(SELECT)
    .single();
  if (error || !data) throw new Error(error?.message ?? "Couldn't add the bet.");
  return fromRow(data as Row);
}

/** Host only (RLS). `winnerName: null` records "resolved, no winner". */
export async function resolveSideBet(id: string, winnerName: string | null): Promise<SideBet> {
  const sb = createSupabaseBrowserClient();
  const { data: { user } } = await sb.auth.getUser();
  const { data, error } = await sb
    .from(TABLE)
    .update({
      winner_name: winnerName,
      resolved_at: new Date().toISOString(),
      resolved_by: user?.id ?? null,
    })
    .eq("id", id)
    .select(SELECT)
    .single();
  if (error || !data) throw new Error(error?.message ?? "Couldn't save the result (host only).");
  return fromRow(data as Row);
}

/** Host only (RLS). */
export async function deleteSideBet(id: string): Promise<void> {
  const sb = createSupabaseBrowserClient();
  const { data: removed, error } = await sb.from(TABLE).delete().eq("id", id).select("id");
  if (error) throw new Error(error.message);
  await makeSureGone(removed, () => sb.from(TABLE).select("id").eq("id", id));
}
