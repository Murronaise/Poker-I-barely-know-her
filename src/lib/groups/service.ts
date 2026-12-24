// The server's client for one group. Use this for anything a group owns; what
// it can reach is decided in wall.ts. createSupabaseServiceClient() sees every
// group, so it's only for things that aren't a group's: logins, crash reports,
// the backup. src/lib/groups/ungrouped.test.ts keeps the list of who uses it.
//
// SERVER ONLY, like ../supabase/service.ts.

import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { createSupabaseServiceClient } from "../supabase/service";
import { unusedLogins } from "../unused-logins";
import { groupFetch } from "./wall";

/** Toby's group: the one that was here before there were groups. */
export const GROUP_ONE = "00000000-0000-4000-8000-000000000001";

export function createGroupClient(groupId: string): SupabaseClient {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) throw new Error("The server's database key is not configured.");
  return createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { fetch: groupFetch(groupId) },
  });
}

/** Logins nobody's ever got into, in any group. Only their ids, so there's nothing to give away. */
export const loginsNeverUsed = async () => unusedLogins(createSupabaseServiceClient());
