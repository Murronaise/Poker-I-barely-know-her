import { getSharedData } from "@/lib/shared-data";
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
  const playerName = player.replace(/-/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
  const lower = playerName.toLowerCase();

  const { games, avatarMap, directory, settlements } = await getSharedData();

  // Case-insensitive, like the old `ilike` lookups.
  const avatarKey = Object.keys(avatarMap).find((n) => n.toLowerCase() === lower);
  const owner = directory.find((d) => d.playerName.toLowerCase() === lower);

  return (
    <ProfileClient
      playerName={playerName}
      initialGames={games}
      initialAvatarUrl={avatarKey ? avatarMap[avatarKey] : null}
      ownerUserId={owner?.userId ?? null}
      settlementPairs={settlements}
      renderedAt={new Date().toISOString()}
    />
  );
}
