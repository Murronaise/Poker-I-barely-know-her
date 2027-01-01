import { drawForGroup } from "@/lib/groups/settings-db";
import { ROW, RowWords } from "@/components/vault/Row";
import { fetchDeletedGameRecords } from "@/lib/soft-delete-db";
import { fetchSavedGames } from "@/lib/games-db";
import { normalizeGame } from "@/lib/game-store";
import RestoreButton from "@/components/RestoreButton";
import { dayAndTime, formatCurrency } from "@/lib/format";
import PageFrame from "@/components/groups/PageFrame";
import EmptyNote from "@/components/EmptyNote";
import { hostPage } from "@/lib/groups/page";

export default async function View({ groupId }: { groupId: string }) {
  await drawForGroup(groupId);
  const { sb } = await hostPage(groupId, "/admin/restore");

  const [records, savedGames] = await Promise.all([
    fetchDeletedGameRecords(sb),
    fetchSavedGames(sb),
  ]);
  
  // Resolve actor names for the "deleted by" column.
  const actorIds = Array.from(
    new Set(records.map((r) => r.deletedBy).filter((id): id is string => Boolean(id))),
  );
  const actorNames = new Map<string, string>();
  if (actorIds.length > 0) {
    const { data: users } = await sb
      .from("users")
      .select("user_id, player_name")
      .in("user_id", actorIds);
    (users ?? []).forEach((u: { user_id: string; player_name: string }) => {
      actorNames.set(u.user_id, u.player_name);
    });
  }

  const allGames = savedGames.map(normalizeGame);

  // For each record, look up the underlying game metadata so the row has
  // a readable label rather than just a hash.
  const decorated = records.map((r) => {
    const game = allGames.find((g) => g.id === r.gameId);
    return { ...r, game };
  });

  return (
    <PageFrame
      back={["/admin", "Host tools"]}
      icon="undo"
      title="Restore games"
      lead="Games that have been deleted. Restoring one puts it back everywhere, results and all."
    >
        {decorated.length === 0 ? (
          <EmptyNote picture="safe" title="Nothing in the bin">
            Every night is where it should be. If you delete one, it waits here so you can put it back.
          </EmptyNote>
        ) : (
          <ul>
            {decorated.map((r) => {
              const actor = r.deletedBy ? actorNames.get(r.deletedBy) : null;
              return (
                <li key={r.gameId} className={ROW}>
                  <RowWords
                    title={r.game ? r.game.date : <span className="text-[#FF9F2E]">Unknown game, {r.gameId}</span>}
                    detail={
                      <>
                        {r.game ? `${r.game.location}, ${r.game.duration}, ${formatCurrency(r.game.totalPot)}` : "Its details can't be found"}
                        <span className="block">
                          Deleted {dayAndTime(r.deletedAt)}
                          {actor ? ` by ${actor}` : ""}
                          {r.reason ? `. ${r.reason}` : ""}
                        </span>
                      </>
                    }
                  />
                  <RestoreButton gameId={r.gameId} />
                </li>
              );
            })}
          </ul>
        )}
    </PageFrame>
  );
}
