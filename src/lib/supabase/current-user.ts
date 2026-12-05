import type { SupabaseClient } from "@supabase/supabase-js";

export type SignedInUser = { id: string; email?: string };

/**
 * Who is signed in, for deciding what UI to show. Uses getClaims(), which
 * verifies the session JWT locally against the project's signing keys
 * (fetched once and cached), instead of getUser(), which calls Supabase Auth
 * over the network every time. Several components ask this on every page, so
 * those round trips added up. Data access is still enforced by RLS on the
 * server; this is only for UI.
 */
export async function getSignedInUser(sb: SupabaseClient): Promise<SignedInUser | null> {
  try {
    const { data, error } = await sb.auth.getClaims();
    const claims = data?.claims;
    if (error || !claims?.sub) return null;
    return {
      id: claims.sub,
      email: typeof claims.email === "string" ? claims.email : undefined,
    };
  } catch {
    return null;
  }
}
