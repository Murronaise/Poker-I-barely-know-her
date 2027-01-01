// Who's where on a board. Rows arrive already ranked.

import type { ReactNode } from "react";
import Link from "@/lib/groups/nav";
import { ArrowDownRight, ArrowUpRight, Crown } from "@/components/icons";
import PlayerAvatar from "@/components/PlayerAvatar";
import { isNegativeFormatted, formatMoney } from "@/lib/money";
import type { LeaderboardRow } from "@/lib/leaderboard-data";
import { profileSlug } from "@/lib/registered-players";
import type { SeasonResult } from "@/lib/seasons";

export type Place = { rank: number; player: string; value: string; detail: ReactNode; badge?: string };

const nights = (n: number) => `${n} ${n === 1 ? "night" : "nights"}`;

export const boardPlaces = (rows: LeaderboardRow[]): Place[] =>
  rows.map((r) => ({
    rank: r.rank,
    player: r.player,
    value: r.value,
    detail: (
      <>
        {nights(r.sessions)},{" "}
        <span className="whitespace-nowrap">
          {r.winRate} won
          {r.trendDirection === "up" ? <ArrowUpRight size={15} className="ml-1.5 inline align-[-2px] text-[#7DFF62]" aria-label="going up" /> : r.trendDirection === "down" ? <ArrowDownRight size={15} className="ml-1.5 inline align-[-2px] text-[#FF6F61]" aria-label="going down" /> : null}
        </span>
      </>
    ),
  }));

/** A season's own table says a little more about each player, and who's its champion. */
export const seasonPlaces = ({ standings, champion, finished }: SeasonResult): Place[] =>
  standings.map((r) => ({
    rank: r.rank,
    player: r.player,
    value: formatMoney(r.net, { signed: true }),
    detail: (
      <>
        <span className="whitespace-nowrap">
          {nights(r.nights)}, {r.wins} won,
        </span>{" "}
        <span className="whitespace-nowrap">best {formatMoney(r.bestNight, { signed: true })}</span>
      </>
    ),
    badge: champion?.player === r.player ? (finished ? "Champion" : "Leading") : undefined,
  }));

export default function Places({
  places,
  me,
  avatarMap,
  taglineMap,
}: {
  places: Place[];
  /** The viewer's own player name, in small letters. */
  me: string | null;
  avatarMap: Record<string, string | null | undefined>;
  taglineMap: Record<string, string | null | undefined>;
}) {
  return (
    <ol>
      {places.map(({ rank, player, value, detail, badge }) => {
        const mine = player.toLowerCase() === me;
        return (
          <li key={player} className={`border-b border-white/[0.08] ${mine ? "-mx-5 bg-[linear-gradient(90deg,#7dff6226,#7dff6208)] px-5 shadow-[inset_4px_0_0_#7DFF62]" : ""}`}>
            <Link href={`/profile/${profileSlug(player)}`} className="flex min-h-[60px] items-center gap-3 py-2 transition-colors hover:bg-white/[0.03]">
              <span className={`w-6 shrink-0 text-center text-[17px] font-bold ${mine ? "text-[#7DFF62]" : "text-[#C9C4B8]"}`}>{rank}</span>
              <PlayerAvatar name={player} avatarUrl={avatarMap[player]} size={42} className="rounded-full" festiveHat={rank === 1 ? "gold" : "red"} />
              <span className="min-w-0 flex-1">
                {/* The amount goes under a name that needs the whole line. */}
                <span className="flex flex-wrap items-baseline justify-between gap-x-3">
                  <span className={`min-w-0 break-words text-[17px] font-bold leading-tight ${mine ? "text-[#7DFF62]" : ""}`}>
                    {player}
                    {mine && <span className="sr-only"> (you)</span>}
                  </span>
                  <span className={`shrink-0 whitespace-nowrap text-[19px] font-bold ${isNegativeFormatted(value) ? "text-[#FF6F61]" : value.startsWith("+") ? "text-[#7DFF62]" : ""}`}>{value}</span>
                </span>
                {badge && (
                  <span className="flex items-center gap-1 text-[14.5px] font-bold text-[#E8C98F]">
                    <Crown size={15} aria-hidden="true" />
                    {badge}
                  </span>
                )}
                {taglineMap[player] && <span className="block text-[14.5px] leading-snug text-[#C9C4B8]">{taglineMap[player]}</span>}
                <span className="block text-[14.5px] leading-snug text-[#C9C4B8]">{detail}</span>
              </span>
            </Link>
          </li>
        );
      })}
    </ol>
  );
}
