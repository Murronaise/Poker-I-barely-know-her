// Logins nobody's got into yet: made quietly when a host added an answer for
// someone, or an email sign-up that was never finished. Whoever it is isn't on
// the app yet, however it looks in user_directory. Server only.

import type { SupabaseClient } from "@supabase/supabase-js";

/** Their user ids. Empty if it can't be read, so everyone with a login counts as being on the app. */
export async function unusedLogins(service: SupabaseClient): Promise<ReadonlySet<string>> {
  try {
    const { data, error } = await service.auth.admin.listUsers({ page: 1, perPage: 1000 });
    if (error) throw error;
    return new Set(data.users.filter((u) => !u.last_sign_in_at).map((u) => u.id));
  } catch (err) {
    console.error("[unused-logins] couldn't read who's been in", err);
    return new Set();
  }
}
