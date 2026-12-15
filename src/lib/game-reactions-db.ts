// Roadmap item M3: emoji reactions on a finished game (👍 🔥 😂 💰 😅).
// Pure social glue, no moderation.
//
// Backed by `game_reactions` (supabase/migrations/20261215_game_reactions.sql,
// STATUS: NOT YET APPLIED). Until that migration is applied the table doesn't
// exist, so the read here reports `null` ("unavailable") and the reactions row
// simply doesn't show instead of breaking the results or history page.
//
// Reads run from either side (server for the history page, browser for the
// results screen); writes run in the browser and are gated by RLS (only a
// player on that game's roster, only as themselves; you can only remove your
// own). One reaction per person per emoji per game (the primary key), so
// tapping an emoji again toggles it off.

import type { SupabaseClient } from "@supabase/supabase-js";
import { createSupabaseBrowserClient } from "./supabase/client";

const TABLE = "game_reactions";

/** The allowed reactions, in display order. Mirrors the CHECK in the migration. */
export const REACTION_EMOJI = ["👍", "🔥", "😂", "💰", "😅"] as const;
export type ReactionEmoji = (typeof REACTION_EMOJI)[number];

export type GameReaction = {
  userId: string;
  playerName: string;
  emoji: string;
  createdAt: string;
};

type Row = { user_id: string; player_name: string; emoji: string; created_at: string };

const SELECT = "user_id, player_name, emoji, created_at";

const fromRow = (r: Row): GameReaction => ({
  userId: r.user_id,
  playerName: r.player_name,
  emoji: r.emoji,
  createdAt: r.created_at,
});

export type ReactionSummary = {
  emoji: ReactionEmoji;
  count: number;
  /** True when the viewer is one of the reactors. */
  mine: boolean;
  /** Who reacted, oldest first (for the tooltip). */
  names: string[];
};

/**
 * One entry per allowed emoji, in display order, with its count, whether the
 * viewer is among the reactors, and who reacted. Reactions with an emoji
 * outside the allowed set are ignored.
 */
export function summariseReactions(
  reactions: GameReaction[],
  viewerId: string | null,
): ReactionSummary[] {
  const sorted = [...reactions].sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  return REACTION_EMOJI.map((emoji) => {
    const these = sorted.filter((r) => r.emoji === emoji);
    return {
      emoji,
      count: these.length,
      mine: viewerId !== null && these.some((r) => r.userId === viewerId),
      names: these.map((r) => r.playerName),
    };
  });
}

/** Never throws: `null` when the table doesn't exist yet or the query fails. */
export async function fetchGameReactions(
  client: SupabaseClient,
  gameId: string,
): Promise<GameReaction[] | null> {
  try {
    const { data, error } = await client
      .from(TABLE)
      .select(SELECT)
      .eq("game_id", gameId)
      .order("created_at", { ascending: true });
    if (error || !data) return null;
    return (data as Row[]).map(fromRow);
  } catch {
    return null;
  }
}

/** Add the signed-in player's reaction. Throws on failure (the UI toasts it). */
export async function addGameReaction(
  gameId: string,
  emoji: ReactionEmoji,
  playerName: string,
): Promise<GameReaction> {
  const sb = createSupabaseBrowserClient();
  const { data: { user } } = await sb.auth.getUser();
  if (!user) throw new Error("Sign in to react.");
  const { data, error } = await sb
    .from(TABLE)
    .insert({ game_id: gameId, user_id: user.id, player_name: playerName, emoji })
    .select(SELECT)
    .single();
  if (error || !data) throw new Error(error?.message ?? "Couldn't add your reaction.");
  return fromRow(data as Row);
}

/** Remove the signed-in player's own reaction (RLS stops anyone removing another's). */
export async function removeGameReaction(gameId: string, emoji: ReactionEmoji): Promise<void> {
  const sb = createSupabaseBrowserClient();
  const { data: { user } } = await sb.auth.getUser();
  if (!user) throw new Error("Sign in to react.");
  const { error } = await sb
    .from(TABLE)
    .delete()
    .eq("game_id", gameId)
    .eq("user_id", user.id)
    .eq("emoji", emoji);
  if (error) throw new Error(error.message);
}
