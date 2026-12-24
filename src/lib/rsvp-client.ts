// Browser-side RSVP write for the "Next game" card (results page and Me), and
// the words every place that takes a vote uses once it's saved.

import type { SupabaseClient } from "@supabase/supabase-js";
import { hostsWillBeTold } from "@/lib/drop-out-words";
import { nightStarts } from "@/lib/format";
import type { PollOption, RsvpResponse } from "@/lib/polls";
import { makeSureGone } from "@/lib/really-gone";

/** What the pop-up says once a vote is saved. null = the vote was taken away. */
export function voteSavedMessage(response: RsvpResponse | null, gameDate: string): string {
  const night = new Date(`${gameDate}T12:00:00Z`).toLocaleDateString("en-GB", {
    weekday: "short",
    day: "numeric",
    month: "short",
    timeZone: "UTC",
  });
  if (response === null) return `Vote cleared for ${night}`;
  if (response === "yes") return `You're in for ${night}`;
  return response === "maybe" ? `Marked maybe for ${night}` : `Marked you out for ${night}`;
}

/**
 * "Toby will be told.", for someone who's just pulled out of these nights. Null if none of them is locked
 * in and still to come, or they're the only host. The vote's saved by now, so this never throws.
 */
export async function whoWillBeTold(
  sb: SupabaseClient,
  userId: string,
  nights: Pick<PollOption, "game_date" | "start_time">[],
  now: Date = new Date(),
): Promise<string | null> {
  const dates = nights.filter((n) => now < nightStarts(n.game_date, n.start_time)).map((n) => n.game_date);
  if (dates.length === 0) return null;
  const [locked, hosts] = await Promise.all([
    sb.from("push_sends").select("ref").eq("kind", "game-confirmed").in("ref", dates),
    sb.from("user_directory").select("player_name").eq("is_admin", true).neq("user_id", userId),
  ]);
  if (!locked.data?.length) return null;
  return hostsWillBeTold(((hosts.data ?? []) as { player_name: string }[]).map((h) => h.player_name));
}

/**
 * Make this the player's own answer for a night. null = no answer. Works by
 * night and player, never by a row's id: they may have answered on another
 * phone, or been answered for, since this screen last looked. Gives back the
 * answer's id.
 */
export async function saveRsvp(
  sb: SupabaseClient,
  { pollId, optionId, userId, response }: { pollId: string; optionId: string; userId: string; response: RsvpResponse | null },
): Promise<string | null> {
  if (response === null) {
    const { data: removed, error } = await sb.from("rsvps").delete().eq("poll_option_id", optionId).eq("user_id", userId).select("id");
    if (error) throw error;
    await makeSureGone(removed, () => sb.from("rsvps").select("id").eq("poll_option_id", optionId).eq("user_id", userId));
    return null;
  }
  const { data, error } = await sb
    .from("rsvps")
    .upsert({ poll_id: pollId, poll_option_id: optionId, user_id: userId, response }, { onConflict: "poll_option_id,user_id" })
    .select("id")
    .single();
  if (error) throw error;
  return data.id as string;
}
