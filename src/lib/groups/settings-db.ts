// Reading and saving a group's settings.
//
// SERVER ONLY.

import { unstable_cache } from "next/cache";
import { createGroupClient, GROUP_ONE } from "./service";
import { drawWith, settingsFrom, THE_USUAL, type GroupSettings, type SettingsMember } from "./settings";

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
