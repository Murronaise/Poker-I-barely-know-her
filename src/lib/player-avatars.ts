// Shared, cached read of the `players` roster (name + avatar_url) for client
// pages. Most pages need the avatar map, and before this each one fetched
// the same rows again on every navigation. Like game-store, the cache lives
// in the browser only; on the server every call fetches fresh.
//
// Avatar uploads call `clearPlayerAvatarsCache()` so a new picture shows up
// straight away; the short TTL covers changes made on another device.

import type { SupabaseClient } from "@supabase/supabase-js";

export type PlayerAvatarRow = { name: string; avatar_url: string | null };

/** A voter resolved from `rsvps.user_id` to their display name + avatar. */
export type VoterAvatar = { userId: string; name: string; avatarUrl: string | null };

const TTL_MS = 5 * 60_000;

let cached: { rows: PlayerAvatarRow[]; at: number } | null = null;
let inFlight: Promise<{ data: PlayerAvatarRow[] | null }> | null = null;

export function clearPlayerAvatarsCache(): void {
  cached = null;
  inFlight = null;
}

/**
 * Same shape as `sb.from("players").select("name, avatar_url")` (`{ data }`)
 * so call sites can swap it in directly. Concurrent callers share one
 * request; repeat callers within the TTL get the cached rows.
 */
export async function fetchPlayerAvatars(
  sb: SupabaseClient,
): Promise<{ data: PlayerAvatarRow[] | null }> {
  const browser = typeof window !== "undefined";
  if (browser && cached && Date.now() - cached.at < TTL_MS) {
    return { data: cached.rows };
  }
  if (browser && inFlight) return inFlight;

  const load = (async () => {
    const { data, error } = await sb.from("players").select("name, avatar_url");
    if (error || !data) return { data: null };
    const rows = data as PlayerAvatarRow[];
    if (browser) cached = { rows, at: Date.now() };
    return { data: rows };
  })();

  if (!browser) return load;
  const p = load.finally(() => {
    if (inFlight === p) inFlight = null;
  });
  inFlight = p;
  return p;
}

/**
 * Resolve a list of `rsvps.user_id` values to display name + avatar, for
 * rendering a face stack (e.g. "who's said yes to the next game"). Joins
 * `user_directory` (user_id -> player_name, same security-definer view used
 * elsewhere) with the `players` avatar map. Returns an empty list for an
 * empty input without hitting the network.
 */
export async function fetchVotersWithAvatars(
  sb: SupabaseClient,
  userIds: readonly string[],
): Promise<VoterAvatar[]> {
  if (userIds.length === 0) return [];
  const [{ data: usersData }, { data: avatarsData }] = await Promise.all([
    sb.from("user_directory").select("user_id, player_name").in("user_id", userIds),
    fetchPlayerAvatars(sb),
  ]);
  const avatarByName = new Map<string, string | null>();
  (avatarsData ?? []).forEach((p) => avatarByName.set(p.name, p.avatar_url));
  return ((usersData ?? []) as { user_id: string; player_name: string }[]).map((u) => ({
    userId: u.user_id,
    name: u.player_name,
    avatarUrl: avatarByName.get(u.player_name) ?? null,
  }));
}
