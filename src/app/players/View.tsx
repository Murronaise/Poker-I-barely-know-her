import { drawForGroup } from "@/lib/groups/settings-db";
import { getSharedData } from "@/lib/shared-data";
import PlayersClient from "./PlayersClient";

export default async function PlayersIndexPage({ groupId }: { groupId: string }) {
  await drawForGroup(groupId);
  const { games, aliasPairs, avatarMap, directory } = await getSharedData(groupId);
  return (
    <PlayersClient
      games={games}
      aliasPairs={aliasPairs}
      avatarMap={avatarMap}
      registeredNames={directory.map((d) => d.playerName)}
    />
  );
}
