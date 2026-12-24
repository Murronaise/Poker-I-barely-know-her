// Resolve a signed-in account to the roster name(s) it answers to.
//
// Moved out of the now-deleted payment-claims.ts (the removed "I've paid"
// feature) — this helper is generic account/roster plumbing used well beyond
// that feature (Account page, the balance hook, the game history page), so it
// outlived it.

import type { SupabaseClient } from "@supabase/supabase-js";
import { escapeIlike } from "@/lib/sql-escape";

/**
 * The roster keys that belong to an account: its player_name, plus every
 * alias whose canonical name is that player_name. Lower-cased. Empty when the
 * account has no player name. Throws if they can't be read: a name missed here
 * would leave nights out of what somebody owes.
 */
export async function accountPlayerKeys(
  client: SupabaseClient,
  userId: string,
): Promise<{ playerName: string | null; keys: string[] }> {
  const { data: profile, error: profileError } = await client
    .from("users")
    .select("player_name")
    .eq("user_id", userId)
    .maybeSingle();
  if (profileError) throw new Error(`reading the account's name: ${profileError.message}`);
  const playerName = (profile?.player_name as string | null | undefined)?.trim() || null;
  if (!playerName) return { playerName: null, keys: [] };
  const keys = new Set<string>([playerName.toLowerCase()]);
  const { data: aliases, error: aliasError } = await client
    .from("player_aliases")
    .select("alias_lower, canonical_name")
    .ilike("canonical_name", escapeIlike(playerName));
  if (aliasError) throw new Error(`reading the account's other names: ${aliasError.message}`);
  ((aliases ?? []) as { alias_lower: string; canonical_name: string }[]).forEach((a) => {
    if (a.canonical_name.toLowerCase() === playerName.toLowerCase()) {
      keys.add(a.alias_lower.trim().toLowerCase());
    }
  });
  return { playerName, keys: Array.from(keys) };
}
