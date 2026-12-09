// Browser-side RSVP write shared by the Me dashboard. Same toggle semantics as
// the calendar on /games/poll: tapping your current answer clears it, tapping
// a different one changes it, and no existing row inserts one.

import type { SupabaseClient } from "@supabase/supabase-js";
import type { Rsvp, RsvpResponse } from "@/lib/polls";

export async function saveRsvp(
  sb: SupabaseClient,
  args: {
    existing: Rsvp | undefined;
    pollId: string;
    optionId: string;
    userId: string;
    response: RsvpResponse;
  },
): Promise<void> {
  const { existing, pollId, optionId, userId, response } = args;
  if (existing && existing.response === response) {
    const { error } = await sb.from("rsvps").delete().eq("id", existing.id);
    if (error) throw error;
  } else if (existing) {
    const { error } = await sb.from("rsvps").update({ response }).eq("id", existing.id);
    if (error) throw error;
  } else {
    const { error } = await sb.from("rsvps").insert({
      poll_id: pollId,
      poll_option_id: optionId,
      user_id: userId,
      response,
    });
    if (error) throw error;
  }
}
