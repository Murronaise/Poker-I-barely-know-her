"use client";

// The opponent this player does best against, and the one they lose the most to, each opening the two of them
// side by side.

import { useMemo } from "react";
import Link from "@/lib/groups/nav";
import { ChevronRight } from "@/components/icons";
import PlayerAvatar from "@/components/PlayerAvatar";
import { ROW, RowWords } from "@/components/vault/Row";
import type { HistoricalGame } from "@/lib/historical-games";
import { formatCurrency } from "@/lib/format";
import { computePlayerRivals, rivalsHref, type RivalRecord } from "@/lib/rivalries";

export default function ProfileRivals({
  playerName,
  games,
  photoOf,
  isMine,
}: {
  playerName: string;
  games: HistoricalGame[];
  photoOf: (name: string) => string | undefined;
  /** The viewer owns this profile, so say "your". */
  isMine: boolean;
}) {
  const { best, nemesis } = useMemo(() => computePlayerRivals(games, playerName), [games, playerName]);

  const row = (label: string, record: RivalRecord | null, none: string) =>
    record ? (
      <Link href={rivalsHref(playerName, record.opponent)} className={ROW}>
        <PlayerAvatar name={record.opponent} avatarUrl={photoOf(record.opponent)} size={46} className="rounded-full" />
        <RowWords
          title={<span className="break-words">{record.opponent}</span>}
          detail={
            <>
              <span className={record === best ? "text-[#7DFF62]" : "text-[#FF6F61]"}>{label}</span>. {record.sharedGames} shared, ahead {record.ahead}, behind {record.behind}
            </>
          }
        />
        <span className={`shrink-0 text-[17px] font-bold ${record.net >= 0 ? "text-[#7DFF62]" : "text-[#FF6F61]"}`}>{formatCurrency(record.net, true)}</span>
        <ChevronRight size={16} aria-hidden="true" className="-ml-2 shrink-0 text-[#C9C4B8]" />
      </Link>
    ) : (
      <div className={ROW}>
        <RowWords title={label} detail={none} />
      </div>
    );

  return (
    <>
      {row("Best opponent", best, "No profitable rivalry yet")}
      {row("Nemesis", nemesis, `Nobody has ${isMine ? "your" : `${playerName}'s`} number`)}
    </>
  );
}
