// The door on every page under /g/<code>/. A new group's nights, names and money
// are for its own members (Toby, 24 December 2026) unless its host opens it up.
// Each page asks for itself: a layout isn't run again when you move between pages.
//
// SERVER ONLY.

import { cache } from "react";
import { notFound, redirect } from "next/navigation";
import { createSupabaseServerClient } from "../supabase/server";
import { createSupabaseServiceClient } from "../supabase/service";
import { inGroup, isGroupCode } from "./address";
import { createGroupClient, GROUP_ONE } from "./service";
import { ownsTheApp, type Group } from "./who";

export const groupPage = cache(async (code: string): Promise<Group> => {
  if (!isGroupCode(code)) notFound();
  const { data: group, error } = await createSupabaseServiceClient().from("groups").select("id, name, signed_out_can_view").eq("link_code", code).maybeSingle();
  if (error) throw error;
  const { data } = await (await createSupabaseServerClient()).auth.getUser();
  if (group?.signed_out_can_view) return { id: group.id, name: group.name };
  // Logged out, a real group and a made-up one look the same.
  if (!data.user) redirect(`/login?message=login-required&next=${encodeURIComponent(`/g/${code}`)}`);
  if (!group) notFound();
  const { data: member, error: failed } = await createGroupClient(group.id).from("group_members").select("id").eq("user_id", data.user.id).is("left_at", null).maybeSingle();
  if (failed) throw failed;
  if (!member) notFound();
  return { id: group.id, name: group.name };
});

/** A group's own address for a page. */
export async function pageIn(groupId: string, path: string): Promise<string> {
  if (groupId === GROUP_ONE) return path;
  const { data, error } = await createGroupClient(groupId).from("groups").select("link_code").eq("id", groupId).maybeSingle();
  if (error) throw error;
  return inGroup(data?.link_code ?? null, path);
}

/** Somebody who can't be here: to log in if they haven't, or that group's Home if they have. */
async function turnAway(groupId: string, path: string, loggedIn: boolean): Promise<never> {
  const home = path.startsWith("/games/") ? "/games" : path.startsWith("/players/") ? "/players" : "/";
  redirect(loggedIn ? await pageIn(groupId, home) : `/login?message=login-required&next=${encodeURIComponent(await pageIn(groupId, path))}`);
}

/**
 * The door on a page only a host or co-host of this group can open. `path` is
 * the page's short address. The database's own rules check again.
 */
export async function hostPage(groupId: string, path: string) {
  const sb = await createSupabaseServerClient(groupId);
  const { data } = await sb.auth.getUser();
  if (!data.user) return turnAway(groupId, path, false);
  const { data: member, error } = await createGroupClient(groupId).from("group_members").select("role, display_name").eq("user_id", data.user.id).is("left_at", null).maybeSingle();
  if (error) throw error;
  if (member?.role !== "host" && member?.role !== "cohost") return turnAway(groupId, path, true);
  return { sb, user: data.user, name: member.display_name as string, role: member.role as "host" | "cohost" };
}

/** The door on the pages about the whole app: what people have sent in, and who's opened it. */
export async function ownerPage(path: string) {
  const host = await hostPage(GROUP_ONE, path);
  return (await ownsTheApp(host.user.id)) ? host : turnAway(GROUP_ONE, path, true);
}
