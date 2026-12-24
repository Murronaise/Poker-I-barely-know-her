import { GROUP_ONE } from "@/lib/groups/service";
import { getSharedData } from "@/lib/shared-data";
import PlayersClient from "./PlayersClient";

// Built on the server from the shared cache (src/lib/shared-data.ts), so the
// roster is in the HTML. Keep revalidate equal to SAFETY_REVALIDATE_SECONDS.
// Browser-only extras (local players, admin button) stay in the client component.
export const revalidate = 300;

export default async function PlayersIndexPage() {
  const { games, aliasPairs, avatarMap, directory } = await getSharedData(GROUP_ONE);
  return (
    <PlayersClient
      games={games}
      aliasPairs={aliasPairs}
      avatarMap={avatarMap}
      registeredNames={directory.map((d) => d.playerName)}
    />
  );
}
