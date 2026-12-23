// Noting when someone goes in or out of a locked-in night (5.13), for the votes the site saves for
// them. The database notes the ones people save themselves. See drop-outs.ts for what happens next.
// Server only, with the service role. Nothing here ever throws: the vote's saved either way.

import type { SupabaseClient } from "@supabase/supabase-js";

type Response = string | null | undefined;

const complain = (err: unknown) => console.error("[night-changes] couldn't note a change:", err);

/** Notes whichever of these changes took them in or out. The database leaves out nights that aren't locked in. */
export async function noteChanges(
  sb: SupabaseClient,
  userId: string,
  changes: { optionId: string; before: Response; after: Response }[],
): Promise<void> {
  for (const { optionId, before, after } of changes) {
    if ((before === "yes") === (after === "yes")) continue;
    try {
      const { error } = await sb.rpc("note_night_change", { p_user_id: userId, p_option_id: optionId, p_came_in: after === "yes" });
      if (error) complain(error.message);
    } catch (err) {
      complain(err);
    }
  }
}

/** For an account that's about to go, taking its votes and name with it. */
export async function noteAccountGoing(sb: SupabaseClient, userId: string, today: string): Promise<void> {
  try {
    const votes = await sb.from("rsvps").select("poll_option_id").eq("user_id", userId).eq("response", "yes");
    if (votes.error) return complain(votes.error.message);
    const ids = (votes.data as { poll_option_id: string }[]).map((v) => v.poll_option_id);
    if (ids.length === 0) return;
    const nights = await sb.from("poll_options").select("id").in("id", ids).gte("game_date", today);
    if (nights.error) return complain(nights.error.message);
    await noteChanges(sb, userId, (nights.data as { id: string }[]).map(({ id }) => ({ optionId: id, before: "yes", after: null })));
  } catch (err) {
    complain(err);
  }
}
