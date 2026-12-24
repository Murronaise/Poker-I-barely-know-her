// The database doesn't call it an error when somebody isn't allowed to remove something, or their login has
// run out: it removes nothing and says all's well. So after a removal that took nothing away, look again.

import type { SupabaseClient } from "@supabase/supabase-js";
import { NOT_ALLOWED } from "./plain-error";

type Rows = { data: unknown[] | null; error: { message: string } | null };

/**
 * Throws unless a removal worked. `removed` is what the delete gave back (it needs a `.select()`), and
 * `lookAgain` reads the same rows. Finding none is fine: somebody else got there first.
 */
export async function makeSureGone(removed: unknown[] | null, lookAgain: () => PromiseLike<Rows>): Promise<void> {
  if (removed && removed.length > 0) return;
  const { data, error } = await lookAgain();
  if (error) throw error;
  if (data && data.length > 0) throw new Error(NOT_ALLOWED);
}

/**
 * The same for rows only people who are logged in can see: looking again would find nothing either way, so
 * check there's still a login.
 */
export async function makeSureLoggedIn(sb: SupabaseClient, removed: unknown[] | null): Promise<void> {
  if (removed && removed.length > 0) return;
  const { data } = await sb.auth.getUser();
  if (!data.user) throw new Error(NOT_ALLOWED);
}
