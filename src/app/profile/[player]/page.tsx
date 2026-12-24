import { GROUP_ONE } from "@/lib/groups/service";
import { getSharedData } from "@/lib/shared-data";
import { playerNameFromSlug } from "@/lib/og-data";
import { pointsRecord } from "@/lib/points-night";
import { resolvePlayerNameFromSlug } from "@/lib/registered-players";
import { aliasMapFromPairs, canonicalisePlayerName } from "@/lib/player-aliases";
import ProfileClient from "./ProfileClient";

// Built on the server from the shared cache (src/lib/shared-data.ts), so the
// player's numbers are in the HTML. The cache is dropped whenever a game,
// player or settlement changes; this is only the backstop (keep it equal to
// SAFETY_REVALIDATE_SECONDS).
export const revalidate = 300;

export default async function ProfilePage({
  params,
}: {
  params: Promise<{ player: string }>;
}) {
  const { player } = await params;

  const { games, aliasPairs, avatarMap, taglineMap, taglinesAvailable, directory, settlements, allPlayerNames, pointsNights } =
    await getSharedData(GROUP_ONE);

  // Find the real stored name whose profileSlug() matches this URL slug
  // (e.g. "jo-jo" -> "Jo-Jo", "dj" -> "DJ") instead of guessing it by
  // rebuilding the slug — that guess breaks any name with a hyphen,
  // underscore or capital letter. Falls back to the old naive rebuild only
  // for a slug that matches nothing we know about yet (e.g. a typo'd URL, or
  // a brand-new player with zero games/avatar/account so far).
  const resolvedName = resolvePlayerNameFromSlug(player, allPlayerNames);
  // A merged name (e.g. "Tobby") opens the canonical player's profile ("Toby"),
  // because that is the name their stats are filed under.
  const playerName = canonicalisePlayerName(
    resolvedName ?? playerNameFromSlug(player),
    aliasMapFromPairs(aliasPairs),
  );
  const lower = playerName.toLowerCase();

  // Case-insensitive, like the old `ilike` lookups.
  const avatarKey = Object.keys(avatarMap).find((n) => n.toLowerCase() === lower);
  const taglineKey = Object.keys(taglineMap).find((n) => n.toLowerCase() === lower);
  const owner = directory.find((d) => d.playerName.toLowerCase() === lower);

  return (
    <ProfileClient
      playerName={playerName}
      initialGames={games}
      aliasPairs={aliasPairs}
      initialAvatarUrl={avatarKey ? avatarMap[avatarKey] : null}
      avatarMap={avatarMap}
      ownerUserId={owner?.userId ?? null}
      settlementPairs={settlements}
      renderedAt={new Date().toISOString()}
      initialTagline={taglineKey ? taglineMap[taglineKey] : null}
      taglinesAvailable={taglinesAvailable}
      points={pointsRecord(pointsNights, playerName)}
    />
  );
}
