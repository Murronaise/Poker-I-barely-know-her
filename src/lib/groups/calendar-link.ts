// A calendar app can't log in, and a group's nights are for its members. So each
// member's calendar has an address of its own that nobody could guess. It stops
// when they leave. Toby's group is open to look at, so it keeps /api/calendar.ics.
//
// SERVER ONLY.

import { createSupabaseServiceClient } from "../supabase/service";
import type { Who } from "./who";
import { createGroupClient } from "./service";

const KEY = /^[0-9a-f]{64}$/;

/** This member's own address for the group's calendar. The same one every time they ask. */
export async function calendarPath({ sb, userId }: Pick<Who, "sb" | "userId">): Promise<string> {
  const find = () => sb.from("calendar_links").select("key").eq("user_id", userId).maybeSingle();
  let { data, error } = await find();
  if (!error && !data) {
    const { error: unsaved } = await sb.from("calendar_links").insert({ user_id: userId });
    // Two taps at once: the first one's is as good.
    if (unsaved && unsaved.code !== "23505") throw unsaved;
    ({ data, error } = await find());
  }
  if (error) throw error;
  if (!data) throw new Error("the calendar's address wasn't kept");
  return `/api/calendar/${data.key}.ics`;
}

/** Whose calendar an address is for: null if it's made up, or they've left. Throws if it couldn't be looked up. */
export async function calendarFor(file: string): Promise<{ groupId: string; name: string } | null> {
  const key = file.replace(/\.ics$/, "");
  if (!KEY.test(key)) return null;
  const { data: link, error } = await createSupabaseServiceClient().from("calendar_links").select("group_id, user_id").eq("key", key).maybeSingle();
  if (error) throw error;
  if (!link) return null;
  const sb = createGroupClient(link.group_id);
  const [member, group] = await Promise.all([
    sb.from("group_members").select("id").eq("user_id", link.user_id).is("left_at", null).maybeSingle(),
    sb.from("groups").select("name").eq("id", link.group_id).maybeSingle(),
  ]);
  if (member.error) throw member.error;
  if (group.error) throw group.error;
  return member.data && group.data ? { groupId: link.group_id, name: group.data.name } : null;
}
