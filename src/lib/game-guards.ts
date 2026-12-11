// Shared check for API routes that act on one game (payment claims, payouts,
// "results are in" pushes, payment reminders): a soft-deleted game must not
// be paid, claimed, settled or pushed about, and a failed "is it deleted?"
// read must not be treated as "no".

import type { SupabaseClient } from "@supabase/supabase-js";
import { isGameDeletedOrThrow } from "./soft-delete-db";

export type GameBlock = { status: number; error: string };

/**
 * Returns null when the game may be acted on, or the HTTP status and message
 * to refuse with: 404 when it has been deleted, 503 when we couldn't check.
 */
export async function gameActionBlock(
  client: SupabaseClient,
  gameId: string,
): Promise<GameBlock | null> {
  try {
    if (await isGameDeletedOrThrow(client, gameId)) {
      return { status: 404, error: "This game was deleted." };
    }
    return null;
  } catch (err) {
    console.error("[game-guards] deleted-game check failed", err);
    return { status: 503, error: "Couldn't check the game right now. Please try again." };
  }
}
