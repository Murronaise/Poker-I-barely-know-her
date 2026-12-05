// Shared, cached read of the `players` roster (name + avatar_url) for client
// pages. Most pages need the avatar map, and before this each one fetched
// the same rows again on every navigation. Like game-store, the cache lives
// in the browser only; on the server every call fetches fresh.
//
// Avatar uploads call `clearPlayerAvatarsCache()` so a new picture shows up
// straight away; the short TTL covers changes made on another device.

import type { SupabaseClient } from "@supabase/supabase-js";

export type PlayerAvatarRow = { name: string; avatar_url: string | null };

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

/** name -> avatar_url, skipping players without one. */
export function toAvatarMap(rows: PlayerAvatarRow[] | null | undefined): Record<string, string> {
  const map: Record<string, string> = {};
  (rows ?? []).forEach((p) => {
    if (p.avatar_url) map[p.name] = p.avatar_url;
  });
  return map;
}
