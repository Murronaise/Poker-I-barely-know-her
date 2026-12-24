// Everyone a host might invite or answer for, worked out in one place so Invites
// and Polls always agree on who's on the app. Server only: who's been sent a
// link is never shown to anyone but a host.

import type { SupabaseClient } from "@supabase/supabase-js";
import { unusedInvites, type InviteRow } from "./invites";
import { aliasMapFromPairs, canonicalisePlayerName } from "./player-aliases";
import { GROUP_ONE } from "./groups/service";
import { getSharedData } from "./shared-data";
import { unusedLogins } from "./unused-logins";
import { nightsPlayed } from "./welcome-story";

export type AppPerson = {
  name: string;
  photo: string | null;
  /** How many nights they've played. */
  nights: number;
  /** Their login, whether or not anyone's ever got into it. */
  userId: string | null;
  isAdmin: boolean;
  /** They've been in at least once. */
  onApp: boolean;
  /** The last link they were sent and haven't used, even if it's run out. */
  link: InviteRow | null;
  /** Has played, has a login or has been sent a link. The rest are only names on the roster. */
  regular: boolean;
};

/** Everyone on the roster, in the results, with a login or sent a link, under one spelling each. */
export async function loadAppPeople(sb: SupabaseClient, service: SupabaseClient): Promise<AppPerson[]> {
  const [{ statGames, avatarMap, aliasPairs, allPlayerNames }, directory, links, unused] = await Promise.all([
    getSharedData(GROUP_ONE),
    sb.from("user_directory").select("user_id, player_name, is_admin"),
    unusedInvites(service),
    unusedLogins(service),
  ]);
  if (directory.error) throw new Error(`reading the accounts failed: ${directory.error.message}`);
  const accounts = new Map(
    (directory.data as { user_id: string; player_name: string; is_admin: boolean | null }[]).map((a) => [a.player_name.toLowerCase(), a]),
  );
  const photos = new Map(Object.entries(avatarMap).map(([name, url]) => [name.toLowerCase(), url]));
  const aliases = aliasMapFromPairs(aliasPairs);
  const names = new Map<string, string>();
  for (const name of [
    ...[...accounts.values()].map((a) => a.player_name),
    ...allPlayerNames.map((n) => canonicalisePlayerName(n, aliases)),
    ...[...links.values()].map((l) => l.player_name),
  ]) {
    if (!names.has(name.toLowerCase())) names.set(name.toLowerCase(), name);
  }
  return [...names].map(([key, name]) => {
    const account = accounts.get(key);
    const link = links.get(key) ?? null;
    const nights = nightsPlayed(statGames, name).length;
    return {
      name,
      photo: photos.get(key) ?? null,
      nights,
      userId: account?.user_id ?? null,
      isAdmin: account?.is_admin === true,
      onApp: !!account && !unused.has(account.user_id),
      link,
      regular: nights > 0 || !!account || !!link,
    };
  });
}
