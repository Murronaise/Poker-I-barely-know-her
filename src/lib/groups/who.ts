// Who's asking, and in which group. Every server action starts here:
//
//   const who = await requireHost("Only a host can do that.");
//   if (who.no) return who.no;
//   who.sb   // reads and writes this group's things and nobody else's
//
// The group comes from the address (/g/<code>/…). src/proxy.ts takes the code
// out and passes it on as a header; with no code it's group one, so today's
// addresses carry on working. The header only says which group is wanted:
// being let in is checked against group_members every time.
//
// SERVER ONLY.

import { headers } from "next/headers";
import { NextResponse } from "next/server";
import type { SupabaseClient } from "@supabase/supabase-js";
import { createSupabaseServerClient } from "../supabase/server";
import { createSupabaseServiceClient } from "../supabase/service";
import { GROUP_HEADER, isGroupCode } from "./address";
import { startGroup } from "./now";
import { createGroupClient, GROUP_ONE } from "./service";
import { loadGroupSettings } from "./settings-db";

export type Group = { id: string; name: string };
export type GroupRole = "host" | "cohost" | "player";
export type Who = {
  no?: undefined;
  group: Group;
  userId: string;
  email: string | undefined;
  memberId: string;
  /** Their name in this group. They can have another in the next one. */
  name: string;
  role: GroupRole;
  /** A host or a co-host of THIS group. */
  isHost: boolean;
  /** This group's things and nobody else's. */
  sb: SupabaseClient;
};
export type Refused = { no: NextResponse };

const refuse = (status: number, error: string): Refused => ({ no: NextResponse.json({ ok: false, error }, { status }) });

/** The group the address names: null if there's no such group. Throws if it couldn't be looked up. */
export async function wantedGroup(): Promise<Group | null> {
  const code = (await headers()).get(GROUP_HEADER);
  if (code !== null && !isGroupCode(code)) return null;
  const all = createSupabaseServiceClient().from("groups").select("id, name");
  const { data, error } = await (code === null ? all.eq("id", GROUP_ONE) : all.eq("link_code", code)).maybeSingle();
  if (error) throw error;
  return data as Group | null;
}

/**
 * For a link that lets someone answer without logging in: the group those
 * nights belong to, if it's just the one and they're still in it.
 */
export async function groupOfAnswerLink(userId: string, optionIds: string[]): Promise<{ groupId: string; sb: SupabaseClient } | null> {
  const { data, error } = await createSupabaseServiceClient().from("poll_options").select("group_id").in("id", optionIds);
  if (error) throw error;
  const groups = new Set((data as { group_id: string }[]).map((o) => o.group_id));
  if (groups.size !== 1) return null;
  const [groupId] = groups;
  const sb = createGroupClient(groupId);
  const { data: member, error: failed } = await sb.from("group_members").select("id").eq("user_id", userId).is("left_at", null).maybeSingle();
  if (failed) throw failed;
  return member ? { groupId, sb } : null;
}

export async function requireMember(signedOut = "Log in first."): Promise<Who | Refused> {
  // Before anything's waited for: see now.ts.
  const now = startGroup();
  const mine = await createSupabaseServerClient();
  const { data } = await mine.auth.getUser();
  const user = data.user;
  if (!user) return refuse(401, signedOut);
  try {
    const group = await wantedGroup();
    // The same answer whether the group's missing or just not theirs.
    if (!group) return refuse(404, "We couldn't find that group.");
    const sb = createGroupClient(group.id);
    const { data: member, error } = await sb
      .from("group_members").select("id, display_name, role").eq("user_id", user.id).is("left_at", null).maybeSingle();
    if (error) throw error;
    if (!member) return refuse(404, "We couldn't find that group.");
    now.settings = await loadGroupSettings(group.id);
    const role = member.role as GroupRole;
    return { group, userId: user.id, email: user.email, memberId: member.id, name: member.display_name, role, isHost: role !== "player", sb };
  } catch (err) {
    console.error("[groups] couldn't check who's asking", err);
    return refuse(503, "Couldn't check that. Try again.");
  }
}

/** Whoever runs the app itself: they started the first group. Being its co-host isn't enough. */
export async function ownsTheApp(userId: string): Promise<boolean> {
  const { data, error } = await createGroupClient(GROUP_ONE).from("groups").select("created_by").eq("id", GROUP_ONE).maybeSingle();
  if (error) throw error;
  return data?.created_by === userId;
}

export async function requireHost(playersSee = "Only a host can do that.", signedOut?: string): Promise<Who | Refused> {
  const who = await requireMember(signedOut);
  if (who.no) return who;
  return who.isHost ? who : refuse(403, playersSee);
}
