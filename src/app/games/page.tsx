import { GROUP_ONE } from "@/lib/groups/service";
import { getSharedData } from "@/lib/shared-data";
import GamesClient from "./GamesClient";

// Built on the server from the shared cache (src/lib/shared-data.ts), so the
// list is in the HTML. Keep revalidate equal to SAFETY_REVALIDATE_SECONDS.
// Who is admin stays in the client component (it is personal).
export const revalidate = 300;

export default async function GamesIndexPage() {
  const { games, pointsNights, avatarMap, settlements } = await getSharedData(GROUP_ONE);
  return <GamesClient initialGames={games} pointsNights={pointsNights} avatarMap={avatarMap} settlementPairs={settlements} />;
}
