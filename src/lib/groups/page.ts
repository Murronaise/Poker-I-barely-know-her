// The door on every page under /g/<code>/. A new group's nights, names and money
// are for its own members (Toby, 24 December 2026) unless its host opens it up.
// Each page asks for itself: a layout isn't run again when you move between pages.
//
// SERVER ONLY.

import { cache } from "react";
import { notFound, redirect } from "next/navigation";
import { createSupabaseServerClient } from "../supabase/server";
import { createSupabaseServiceClient } from "../supabase/service";
import { isGroupCode } from "./address";
import { createGroupClient } from "./service";
import type { Group } from "./who";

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
