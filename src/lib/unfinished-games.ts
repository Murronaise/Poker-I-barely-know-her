// The morning after: tell the hosts if last night's game was never ended (server-only).
//
// Until End Game is tapped nobody's results count and nobody can settle up, and it's
// easy to forget at 2am. Runs from the daily poll-housekeeping cron at 08:00 UTC.
// Once per game: a push_sends "unfinished-game" row is claimed before sending, and
// released again if nothing could be delivered. Test games are never mentioned.

import type { SupabaseClient } from "@supabase/supabase-js";
import { alertHosts } from "@/lib/admin-alert";
import { fetchLeftoverLiveGames, type LeftoverLiveGame } from "@/lib/live-games-active";
import { claimPushSend, releasePushSend } from "@/lib/push-sends";

const HOUR = 60 * 60 * 1000;
/** Touched more recently than this, it may still be going. */
const QUIET_MS = 3 * HOUR;
/** Older ones are on the Leftover Live Games page already; no need to nag about them. */
const RECENT_MS = 48 * HOUR;

export function needsEnding(games: LeftoverLiveGame[], now: Date): LeftoverLiveGame[] {
  return games.filter((g) => {
    const idle = now.getTime() - Date.parse(g.updatedAt);
    return idle >= QUIET_MS && idle <= RECENT_MS;
  });
}

export type UnfinishedGamesResult = { skipped: boolean; reason?: string; games: string[]; sent: number; errors: string[] };

export async function remindUnfinishedGames(sb: SupabaseClient, now: Date = new Date()): Promise<UnfinishedGamesResult> {
  const out: UnfinishedGamesResult = { skipped: false, games: [], sent: 0, errors: [] };
  const games = needsEnding(await fetchLeftoverLiveGames(sb), now);
  if (games.length === 0) return { ...out, skipped: true, reason: "every game's been ended" };

  for (const game of games) {
    const claim = await claimPushSend(sb, "unfinished-game", game.id);
    if (claim.status === "duplicate") continue;
    if (claim.status === "error") {
      out.errors.push(`claim: ${claim.error}`);
      continue;
    }
    const result = await alertHosts(
      sb,
      "The last game isn't finished",
      "Put in what everyone finished with and end it, so the results count.",
      `/games/${encodeURIComponent(game.id)}`,
    );
    out.games.push(game.id);
    out.sent += result.sent;
    out.errors.push(...result.errors);
    if (result.sent === 0 && result.errors.length > 0) {
      const released = await releasePushSend(sb, "unfinished-game", game.id);
      if (released) out.errors.push(`release: ${released}`);
    }
  }
  return out;
}
