// Keeps an alert in the group it's about: tapping it opens that group, it never
// takes the place of another group's on the phone, and anybody in more than one
// group is told which one it's from.
//
// SERVER ONLY.

import type { SupabaseClient } from "@supabase/supabase-js";
import type { PushMessage } from "../push";
import { createSupabaseServiceClient } from "../supabase/service";
import { inGroup } from "./address";
import { groupOf, GROUP_ONE } from "./service";

export type GroupsAlert = {
  /** The same alert, with its links and its place on the phone made the group's own. */
  message: PushMessage;
  /** Added to a phone's own label for an alert, so two groups' never clash. */
  mark: string;
  titleFor: (userId: string) => string;
};

/** Never throws: an alert without the group's name beats no alert. */
export async function alertFrom(sb: SupabaseClient, userIds: string[], message: PushMessage): Promise<GroupsAlert> {
  const groupId = groupOf(sb);
  // Not about a group: a crash, a test, something sent in to Toby.
  if (!groupId) return { message, mark: "", titleFor: () => message.title };
  let name = "", code: string | null = null;
  const inSeveral = new Set<string>();
  try {
    const { data: group, error } = await sb.from("groups").select("name, link_code").eq("id", groupId).maybeSingle();
    if (error) throw error;
    name = group?.name ?? "";
    code = groupId === GROUP_ONE ? null : (group?.link_code ?? null);
    const { data: elsewhere, error: unread } = await createSupabaseServiceClient()
      .from("group_members").select("user_id").in("user_id", [...new Set(userIds)]).neq("group_id", groupId).is("left_at", null);
    if (unread) throw unread;
    for (const m of elsewhere ?? []) inSeveral.add(m.user_id as string);
  } catch (err) {
    console.error("[groups] couldn't tell whose alert it is", err);
  }
  const isOne = groupId === GROUP_ONE;
  // Without its address the short one would open Toby's group. Their list of groups is right for anybody.
  const link = (path: string | undefined) => (path === undefined || isOne ? path : code ? inGroup(code, path) : "/groups");
  const mark = isOne ? "" : `:${groupId.slice(-12)}`;
  const says = name && !message.title.includes(name) && !message.body.includes(name);
  return {
    message: { ...message, url: message.url, webUrl: link(message.webUrl ?? message.url ?? "/"), ...(message.tag ? { tag: `${message.tag.slice(0, 80)}${mark}` } : {}) },
    mark,
    titleFor: (userId) => (says && inSeveral.has(userId) ? `${name}: ${message.title}` : message.title),
  };
}
