// Reading and saving a group's settings.
//
// SERVER ONLY.

import type { SupabaseClient } from "@supabase/supabase-js";
import { unstable_cache } from "next/cache";
import { createGroupClient, GROUP_ONE } from "./service";
import { lookOf } from "./look";
import { drawWith, readSettings, settingsFrom, THE_USUAL, type GroupSettings, type SettingsMember } from "./settings";

export const GROUP_SETTINGS_TAG = "group-settings";

// Throws if it can't be read, so a failure is never kept: guessing who holds
// the money would be worse than an error.
async function read(groupId: string): Promise<GroupSettings> {
  const sb = createGroupClient(groupId);
  const [group, members] = await Promise.all([
    sb.from("groups").select("settings").eq("id", groupId).maybeSingle(),
    sb.from("group_members").select("id, display_name, role").is("left_at", null),
  ]);
  if (group.error) throw group.error;
  if (members.error) throw members.error;
  return settingsFrom(group.data?.settings, (members.data ?? []) as SettingsMember[]);
}

/** The group as it is this minute, for changing it. */
export async function groupToEdit(sb: SupabaseClient, groupId: string) {
  const [group, members] = await Promise.all([
    sb.from("groups").select("name, settings, signed_out_can_view, colour, emblem, closes_at").eq("id", groupId).maybeSingle(),
    sb.from("group_members").select("id, display_name, role").is("left_at", null).order("display_name"),
  ]);
  if (group.error) throw group.error;
  if (members.error) throw members.error;
  if (!group.data) throw new Error("that group is gone");
  const people = (members.data ?? []) as SettingsMember[];
  const saved = readSettings(group.data.settings);
  const settings = settingsFrom(saved, people);
  const idOf = (name: string) => people.find((m) => m.display_name === name)?.id ?? "";
  return {
    name: group.data.name as string,
    open: group.data.signed_out_can_view === true,
    look: lookOf(group.data),
    closes: (group.data.closes_at ?? null) as string | null,
    saved,
    settings,
    bankerId: idOf(settings.banker),
    foodPayerId: idOf(settings.foodPayer),
    members: people,
  };
}

// Saving drops the copy. The time's only a backstop.
export const loadGroupSettings = unstable_cache(read, ["group-settings-v1"], { tags: [GROUP_SETTINGS_TAG], revalidate: 3600 });

/** Start every page with this: its money, names and nights are this group's from here on. */
export async function drawForGroup(groupId: string): Promise<GroupSettings> {
  const settings = await loadGroupSettings(groupId);
  drawWith(settings);
  return settings;
}

/** For around every page. The page itself still fails if it can't be read. */
export async function tobysSettings(): Promise<GroupSettings> {
  try {
    return await loadGroupSettings(GROUP_ONE);
  } catch (err) {
    console.error("[groups] couldn't read the settings, using the usual ones", err);
    return THE_USUAL;
  }
}
