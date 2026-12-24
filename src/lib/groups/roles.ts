// Where being a co-host is kept. For Toby's group it's still on the login
// (users.is_admin), and the database copies it to their place in the group.
// Everywhere else their place in the group is the only thing that says so.
//
// SERVER ONLY.

import type { SupabaseClient } from "@supabase/supabase-js";
import { createSupabaseServiceClient } from "../supabase/service";
import { GROUP_ONE } from "./wall";

/** Makes them a co-host or takes it away, but only if it's still as it was read. */
export async function setCohost(sb: SupabaseClient, groupId: string, userId: string, cohost: boolean): Promise<{ changed: boolean; failed: boolean }> {
  if (groupId === GROUP_ONE) {
    const login = await createSupabaseServiceClient().from("users").update({ is_admin: cohost }).eq("user_id", userId).eq("is_admin", !cohost).eq("outside", false).select("user_id");
    // A login made for another group, that joined this one after, is only on the list below.
    if (login.error || login.data.length) return { changed: !login.error, failed: !!login.error };
  }
  const done = await sb.from("group_members").update({ role: cohost ? "cohost" : "player" }).eq("user_id", userId).eq("role", cohost ? "player" : "cohost").is("left_at", null).select("user_id");
  return { changed: !!done.data?.length, failed: !!done.error };
}
