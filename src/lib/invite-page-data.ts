// Looks an invite up for its page and its preview picture. Looking never uses
// a link up: only the button on the page does (POST /api/invites/use).

import { cache } from "react";
import { inviteTeaser, type InviteState } from "./invite-words";
import { findInvite, inviteState } from "./invites";
import { GROUP_ONE } from "./groups/service";
import { getSharedData } from "./shared-data";
import { createSupabaseServiceClient } from "./supabase/service";
import { nightsPlayed } from "./welcome-story";

export type InviteLook = { name: string; state: InviteState; teaser: string };

/** Null for a code we've never made. Shared by everything drawing one request. */
export const lookAtInvite = cache(async (code: string): Promise<InviteLook | null> => {
  const [row, { statGames, directory }] = await Promise.all([
    findInvite(createSupabaseServiceClient(), code),
    getSharedData(GROUP_ONE),
  ]);
  if (!row) return null;
  const name = row.player_name;
  const hasAccount = directory.some((d) => d.playerName.trim().toLowerCase() === name.toLowerCase());
  return {
    name,
    state: inviteState(row, new Date()),
    teaser: inviteTeaser(nightsPlayed(statGames, name).length, hasAccount),
  };
});
