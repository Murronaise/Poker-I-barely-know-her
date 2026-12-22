// Admin status lives in one place only: `users.is_admin` in the database.
// There is deliberately no hard-coded admin email anywhere in the code, so
// nothing sensitive ships to the browser and ownership can change with a
// database edit alone.
//
//  - `lookupIsAdmin(sb, email)`: reads the flag for the signed-in user. Safe
//    to use in client components for showing or hiding admin UI. Row-level
//    security means a player can only ever see their own row, so this can
//    only come back true for an actual admin.
//  - `isAdminDb(sb, email)`: the same check, used on the server before any
//    admin action. Both are fail-closed: any error means "not admin".
//
// Every admin route and mutation also re-checks on the server (and RLS).

import type { SupabaseClient } from "@supabase/supabase-js";

/** Like `lookupIsAdmin`, but null when it couldn't find out (no signal), instead of "no". */
export async function lookupIsAdminOrUnknown(
  sb: SupabaseClient,
  email?: string | null,
): Promise<boolean | null> {
  if (!email) return false;
  try {
    // Filtering on is_admin = true (and taking the first match) keeps this
    // working even if another account edited its own users.email to match.
    const { data, error } = await sb
      .from("users")
      .select("is_admin")
      .eq("email", email)
      .eq("is_admin", true)
      .limit(1);
    if (error) return null;
    return Array.isArray(data) && data[0]?.is_admin === true;
  } catch {
    return null;
  }
}

export async function lookupIsAdmin(
  sb: SupabaseClient,
  email?: string | null,
): Promise<boolean> {
  return (await lookupIsAdminOrUnknown(sb, email)) === true;
}

export async function isAdminDb(
  sb: SupabaseClient,
  email?: string | null,
): Promise<boolean> {
  return lookupIsAdmin(sb, email);
}
