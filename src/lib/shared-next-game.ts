// Server-side, cached read of what Home's next-game card is worked out from, so
// the card is in the HTML instead of waiting for the phone to sign in and ask.
// SERVER ONLY: imports next/cache.
//
// One group's nights and votes, for whoever's allowed to see that group; "my
// vote" is worked out in the browser. Every write to votes,
// nights or lock-ins drops NEXT_GAME_TAG (`refreshNextGameSafely()` from the
// browser, `revalidateTag` in routes), and the browser reads it again after
// loading, so a missed one only lasts until then.

import { unstable_cache } from "next/cache";
import { todayUkIso } from "./format";
import { createGroupClient } from "./groups/service";
import { readNights, voterIds, type NextGameData } from "./next-game-data";
import { SAFETY_REVALIDATE_SECONDS } from "./shared-data";
import { NEXT_GAME_TAG } from "./shared-data-tag";

// Throws on any read error so a failed read is never cached.
async function loadNextGameData(groupId: string): Promise<NextGameData> {
  const sb = createGroupClient(groupId);
  const nights = await readNights(sb, todayUkIso());
  const ids = voterIds(nights.rsvps);
  if (ids.length === 0) return { ...nights, voters: [] };
  const [users, players] = await Promise.all([
    sb.from("user_directory").select("user_id, player_name").in("user_id", ids),
    sb.from("players").select("name, avatar_url"),
  ]);
  const error = users.error ?? players.error;
  if (error) throw error;
  const photos = new Map(
    ((players.data ?? []) as { name: string; avatar_url: string | null }[]).map((p) => [p.name, p.avatar_url]),
  );
  const voters = ((users.data ?? []) as { user_id: string; player_name: string }[]).map((u) => ({
    userId: u.user_id,
    name: u.player_name,
    avatarUrl: photos.get(u.player_name) ?? null,
  }));
  return { ...nights, voters };
}

const getCachedNextGameData = unstable_cache(loadNextGameData, ["next-game-v3"], {
  tags: [NEXT_GAME_TAG],
  revalidate: SAFETY_REVALIDATE_SECONDS,
});

/** Null if it can't be read: the card then loads in the browser, as it would without this. */
export async function getNextGameData(groupId: string): Promise<NextGameData | null> {
  try {
    return await getCachedNextGameData(groupId);
  } catch (err) {
    console.error("[next-game] database read failed:", err);
    return null;
  }
}
