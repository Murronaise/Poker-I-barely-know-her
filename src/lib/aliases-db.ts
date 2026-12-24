// Player-name aliases — admin-curated mapping from a lowercase variant to
// the canonical display name. Used to collapse "toby" + "Toby" + a typo
// like "tobby" into a single roster entry without mutating the historical
// session log.
//
// SELECT is public (RLS allows everyone) so every consumer can canonicalise
// names without an auth round-trip; writes are admin-only.

import type { SupabaseClient } from "@supabase/supabase-js";
import { createSupabaseBrowserClient } from "./supabase/client";
import { recordAudit } from "./audit-log";
import { refreshSharedDataSafely } from "./refresh-shared-data";
import { aliasMapFromRows, type AliasMap } from "./player-aliases";

// The pure bits (the AliasMap type, canonicalisePlayerName, applying merges
// to games) live in player-aliases.ts so server code can use them without
// pulling in the browser Supabase client.
export type { AliasMap } from "./player-aliases";
export { canonicalisePlayerName } from "./player-aliases";

const TABLE = "player_aliases";

export async function fetchAliasMap(client: SupabaseClient): Promise<AliasMap> {
  try {
    return await fetchAliasMapOrThrow(client);
  } catch {
    // Migration not applied — empty map means "no aliases", which is the
    // safe failure mode (the system behaves as it did pre-aliases).
    return new Map();
  }
}

/**
 * Like fetchAliasMap but throws when the read fails. Stats pages use this so
 * a failed read is never cached as "no merges" (which would quietly split a
 * merged player back into two on the leaderboards).
 */
export async function fetchAliasMapOrThrow(client: SupabaseClient): Promise<AliasMap> {
  const { data, error } = await client
    .from(TABLE)
    .select("alias_lower, canonical_name");
  if (error) throw error;
  return aliasMapFromRows(
    (data ?? []) as { alias_lower: string; canonical_name: string }[],
  );
}

export type AliasRecord = {
  aliasLower: string;
  canonicalName: string;
  createdAt: string;
  createdByName: string | null;
};

/** Richer listing for the admin merge page. */
export async function fetchAliasRecords(
  client: SupabaseClient,
): Promise<AliasRecord[]> {
  try {
    const { data, error } = await client
      .from(TABLE)
      .select("alias_lower, canonical_name, created_at, created_by")
      .order("created_at", { ascending: false });
    if (error || !data) return [];
    const actorIds = Array.from(
      new Set(
        data
          .map((r: { created_by: string | null }) => r.created_by)
          .filter((id): id is string => Boolean(id)),
      ),
    );
    const nameById = new Map<string, string>();
    if (actorIds.length > 0) {
      const { data: users } = await client
        .from("user_directory")
        .select("user_id, player_name")
        .in("user_id", actorIds);
      (users ?? []).forEach((u: { user_id: string; player_name: string }) => {
        nameById.set(u.user_id, u.player_name);
      });
    }
    return data.map((r: {
      alias_lower: string;
      canonical_name: string;
      created_at: string;
      created_by: string | null;
    }) => ({
      aliasLower: r.alias_lower,
      canonicalName: r.canonical_name,
      createdAt: r.created_at,
      createdByName: r.created_by ? (nameById.get(r.created_by) ?? null) : null,
    }));
  } catch {
    return [];
  }
}

export async function addAlias(
  aliasInput: string,
  canonicalName: string,
): Promise<void> {
  const trimmed = aliasInput.trim();
  const canonical = canonicalName.trim();
  if (!trimmed || !canonical) {
    throw new Error("Fill in both names.");
  }
  if (trimmed.toLowerCase() === canonical.toLowerCase()) {
    throw new Error("Those are the same name, so there's nothing to merge.");
  }
  const sb = createSupabaseBrowserClient();
  const { data: { user } } = await sb.auth.getUser();
  const { error } = await sb.from(TABLE).insert({
    alias_lower: trimmed.toLowerCase(),
    canonical_name: canonical,
    created_by: user?.id ?? null,
  });
  if (error) throw error;
  void recordAudit("alias", trimmed.toLowerCase(), "add", { canonical });
  // Stats pages are cached on the server; drop it so the merge shows at once.
  await refreshSharedDataSafely();
}

export async function deleteAlias(aliasLower: string): Promise<void> {
  const sb = createSupabaseBrowserClient();
  const { data, error } = await sb.from(TABLE).delete().eq("alias_lower", aliasLower).select("alias_lower");
  if (error) throw error;
  if (!data?.length) throw new Error("That merge wasn't undone. Refresh the page and try again.");
  void recordAudit("alias", aliasLower, "remove");
  await refreshSharedDataSafely();
}
