import StatsClient from "./StatsClient";
import { GROUP_ONE } from "@/lib/groups/service";
import { getSharedData } from "@/lib/shared-data";

// Built on the server from the shared cache (src/lib/shared-data.ts), so the
// numbers are in the HTML. The cache is dropped whenever a game changes; this
// is only the backstop (keep it equal to SAFETY_REVALIDATE_SECONDS).
export const revalidate = 300;

export default async function StatsPage() {
  const { games, aliasPairs } = await getSharedData(GROUP_ONE);
  return <StatsClient initialGames={games} aliasPairs={aliasPairs} />;
}
