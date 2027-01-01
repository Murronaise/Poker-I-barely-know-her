// The Head-to-Head opponent cards on the profile page — split out of
// ProfileClient.tsx. Pure relocation: same JSX, now taking `entries` (the
// already-computed `h2hEntries`) as a prop instead of closing over it.

import Link from "@/lib/groups/nav";
import PlayerAvatar from "@/components/PlayerAvatar";
import { formatMoney } from "@/lib/money";

type H2hRecord = { wins: number; losses: number; draws: number; netVs: number };

export default function HeadToHeadList({
  entries,
  playerName,
  isMine,
}: {
  entries: [string, H2hRecord][];
  playerName: string;
  /** The viewer owns this profile, so say "you". */
  isMine: boolean;
}) {
  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
      {entries.map(([opponent, record]) => {
        const total = record.wins + record.losses + record.draws;
        const winPct = total > 0 ? Math.round((record.wins / total) * 100) : 0;
        const isAhead = record.wins > record.losses;
        const isLevel = record.wins === record.losses;
        return (
          <Link
            key={opponent}
            href={`/profile/${encodeURIComponent(opponent.toLowerCase().replace(/ /g, "-"))}`}
            className="relative flex items-center gap-2 min-[360px]:gap-3 overflow-hidden bg-[linear-gradient(100deg,rgba(232,201,143,0.06),rgba(0,0,0,0.25)_55%)] hover:bg-white/5 border border-white/10 hover:border-cyan-400/40 hover:shadow-[0_0_20px_rgba(232,201,143,0.18)] rounded-xl p-3 pl-4 transition-all group"
          >
            <span
              aria-hidden="true"
              className={`absolute inset-y-0 left-0 w-1 ${
                isLevel ? "bg-white/20" : isAhead ? "bg-[#7DFF62] shadow-[0_0_10px_rgba(57,255,20,0.6)]" : "bg-red-400 shadow-[0_0_10px_rgba(248,113,113,0.5)]"
              }`}
            />
            <div className="relative shrink-0">
              <PlayerAvatar name={opponent} size={52} className="rounded-full border-2 border-white/10 group-hover:border-cyan-400/50 transition-colors" />
              <span
                aria-hidden="true"
                className="absolute -bottom-1 -left-1 rounded-md bg-[#070909] border border-cyan-400/40 px-1 text-xs font-black italic tracking-wide text-cyan-400 leading-tight"
              >
                VS
              </span>
            </div>
            <div className="flex-1 min-w-0">
              <p className="text-base font-bold text-white/90 truncate">{opponent}</p>
              <p className="text-sm text-white/55 tabular-nums whitespace-nowrap">
                <span className="text-[#7DFF62] font-black">{record.wins}W</span>
                <span className="mx-1 text-white/25">–</span>
                <span className="text-red-400 font-black">{record.losses}L</span>
                {record.draws > 0 && <span className="text-white/60 font-bold"> · {record.draws}D</span>}
              </p>
              <p className={`text-xs font-bold tabular-nums mt-1 ${record.netVs >= 0 ? "text-[#7DFF62]/80" : "text-red-400/80"}`}>
                {isMine ? "you're" : `${playerName} is`}{" "}
                <span className="whitespace-nowrap">{formatMoney(record.netVs, { signed: true })}</span>
              </p>
            </div>
            <div className="text-right shrink-0 rounded-lg border border-white/10 bg-black/30 px-2 min-[360px]:px-2.5 py-1.5">
              <p className={`text-lg font-black tabular-nums leading-none ${isAhead ? "text-[#7DFF62]" : "text-red-400"}`}>{winPct}%</p>
              <p className="mt-1 text-xs text-white/60 font-bold">win rate</p>
            </div>
          </Link>
        );
      })}
    </div>
  );
}
