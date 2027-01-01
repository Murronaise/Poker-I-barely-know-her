// A points night's row in Past Sessions: the same ticket as a money night, in
// purple, with chips where the pot would be.

import { nameList } from "@/lib/winner-words";
import Link from "@/lib/groups/nav";
import { Clock, Users } from "@/components/icons";
import Picture from "@/components/Picture";
import PlayerAvatar from "@/components/PlayerAvatar";
import { TicketDateStub, TicketPerforation } from "@/components/SessionTicket";
import { formatGameDate } from "@/lib/format";
import { placings, type PointsNight } from "@/lib/points-night";

export default function PointsNightTicket({ night, avatarMap, latest }: { night: PointsNight; avatarMap: Record<string, string>; latest?: boolean }) {
  const rows = placings(night.players, night.startingChips);
  const top = rows.filter((r) => r.place === 1);
  const names = nameList(top.map((r) => r.name));
  const date = formatGameDate(new Date(night.playedAt));
  return (
    <Link
      href={`/games/points/${encodeURIComponent(night.id)}`}
      aria-label={`${date}: points night, won by ${names}`}
      className="group relative flex min-w-0 items-stretch overflow-hidden rounded-xl border border-[#A9B4BD]/25 bg-[linear-gradient(135deg,rgba(167,139,250,0.13),rgba(167,139,250,0.02)_60%,rgba(0,0,0,0.2))] transition-all duration-200 hover:border-[#A9B4BD]/60 hover:shadow-[0_0_20px_rgba(167,139,250,0.2)]"
    >
      <TicketDateStub date={date} latest={latest} foot="year" className="w-[52px] max-[359px]:w-[44px] md:w-[60px]" />
      <TicketPerforation />
      <div className="flex min-w-0 flex-1 items-center gap-2.5 py-3 pl-3 pr-2 md:pl-4">
        <PlayerAvatar name={top[0].name} avatarUrl={avatarMap[top[0].name]} size={36} className="rounded-full border-2 border-[#A9B4BD]/60" />
        <div className="min-w-0 flex-1">
          <p className="truncate text-[15px] font-bold">{names}</p>
          <p className="text-sm font-bold text-[#C3CCD2]">Won for points</p>
          <p className="mt-1 flex gap-2.5 text-xs text-white/65">
            {night.minutes > 0 && (
              <span className="inline-flex items-center gap-1">
                <Clock size={11} aria-hidden /> {Math.floor(night.minutes / 60)}h {String(night.minutes % 60).padStart(2, "0")}m
              </span>
            )}
            <span className="inline-flex items-center gap-1">
              <Users size={11} aria-hidden /> {rows.length}
            </span>
          </p>
        </div>
        <span aria-hidden className="w-12 shrink-0 md:w-14">
          <Picture name="league" />
        </span>
      </div>
    </Link>
  );
}
