// Who they've played the most, and who came out ahead on those nights.

import Link from "@/lib/groups/nav";
import { ChevronRight } from "@/components/icons";
import PlayerAvatar from "@/components/PlayerAvatar";
import { ROW, RowWords } from "@/components/vault/Row";
import { formatMoney } from "@/lib/money";
import { profileSlug } from "@/lib/registered-players";

type H2hRecord = { wins: number; losses: number; draws: number; netVs: number };

export default function HeadToHeadList({ entries, photoOf }: { entries: [string, H2hRecord][]; photoOf: (name: string) => string | undefined }) {
  return entries.map(([opponent, { wins, losses, draws, netVs }]) => {
    const ahead = Math.round((wins / (wins + losses + draws)) * 100);
    return (
      <Link key={opponent} href={`/profile/${profileSlug(opponent)}`} className={ROW}>
        <PlayerAvatar name={opponent} avatarUrl={photoOf(opponent)} size={46} className="rounded-full" />
        <RowWords
          title={<span className="break-words">{opponent}</span>}
          detail={`Ahead ${wins}, behind ${losses}${draws ? `, level ${draws}` : ""} (${ahead}%)`}
        />
        <span className={`shrink-0 text-[17px] font-bold ${netVs >= 0 ? "text-[#7DFF62]" : "text-[#FF6F61]"}`}>{formatMoney(netVs, { signed: true })}</span>
        <ChevronRight size={16} aria-hidden="true" className="-ml-2 shrink-0 text-[#C9C4B8]" />
      </Link>
    );
  });
}
