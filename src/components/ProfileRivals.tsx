"use client";

// Profile "Rivals" card: the opponent this player profits most against in
// shared games (best opponent) and the one they lose most against (nemesis),
// each linking to the head-to-head page.

import Link from "next/link";
import { useMemo } from "react";
import { Swords, ChevronRight, Smile, Skull } from "lucide-react";
import PlayerAvatar from "@/components/PlayerAvatar";
import type { HistoricalGame } from "@/lib/historical-games";
import { formatCurrency } from "@/lib/format";
import { computePlayerRivals, rivalsHref, type RivalRecord } from "@/lib/rivalries";

function RivalTile({
  player,
  record,
  kind,
  avatarUrl,
  isMine,
}: {
  player: string;
  isMine: boolean;
  record: RivalRecord | null;
  kind: "best" | "nemesis";
  avatarUrl?: string;
}) {
  const best = kind === "best";
  const Icon = best ? Smile : Skull;
  const accent = best ? "text-[#39FF14]" : "text-red-400";
  const label = best ? "Best opponent" : "Nemesis";
  if (!record) {
    return (
      <div className="relative overflow-hidden rounded-xl border border-dashed border-white/10 bg-black/20 p-3 pl-4 flex items-center gap-3 min-h-[76px]">
        <span aria-hidden="true" className="absolute inset-y-0 left-0 w-1 bg-white/10" />
        <div className="w-12 h-12 rounded-full border border-dashed border-white/15 flex items-center justify-center shrink-0">
          <Icon size={18} className="text-white/20" />
        </div>
        <div className="min-w-0">
          <p className="text-xs font-bold tracking-widest uppercase text-white/55">{label}</p>
          <p className="text-sm text-white/60">{best ? "No profitable rivalry yet" : `Nobody has ${isMine ? "your" : `${player}'s`} number`}</p>
        </div>
      </div>
    );
  }
  return (
    <Link
      href={rivalsHref(player, record.opponent)}
      className={`group relative overflow-hidden rounded-xl border border-white/10 p-3 pl-4 flex items-center gap-3 transition-all ${
        best
          ? "bg-[linear-gradient(100deg,rgba(57,255,20,0.08),rgba(0,0,0,0.3)_55%)] hover:border-[#39FF14]/40 hover:shadow-[0_0_20px_rgba(57,255,20,0.2)]"
          : "bg-[linear-gradient(100deg,rgba(248,113,113,0.08),rgba(0,0,0,0.3)_55%)] hover:border-red-400/40 hover:shadow-[0_0_20px_rgba(248,113,113,0.2)]"
      }`}
    >
      <span
        aria-hidden="true"
        className={`absolute inset-y-0 left-0 w-1 ${
          best ? "bg-[#39FF14] shadow-[0_0_10px_rgba(57,255,20,0.6)]" : "bg-red-400 shadow-[0_0_10px_rgba(248,113,113,0.5)]"
        }`}
      />
      <div className="relative shrink-0">
        <PlayerAvatar
          name={record.opponent}
          avatarUrl={avatarUrl}
          size={48}
          className={`rounded-full border-2 ${best ? "border-[#39FF14]/30" : "border-red-400/30"}`}
        />
        <span
          aria-hidden="true"
          className={`absolute -bottom-1 -right-1 w-5 h-5 rounded-full bg-[#0E1117] border flex items-center justify-center ${
            best ? "border-[#39FF14]/50" : "border-red-400/50"
          }`}
        >
          <Icon size={11} className={accent} />
        </span>
      </div>
      <div className="flex-1 min-w-0">
        <p className={`text-xs font-black tracking-widest uppercase ${accent}`}>{label}</p>
        <p className="text-base font-bold text-white/90 truncate">{record.opponent}</p>
        <p className="text-xs text-white/55 tabular-nums">
          {record.sharedGames} shared · ahead {record.ahead}–{record.behind}
        </p>
      </div>
      <div className="text-right shrink-0">
        <p className={`text-lg font-black tabular-nums ${accent}`}>{formatCurrency(record.net, true)}</p>
        <ChevronRight size={14} className="ml-auto text-white/20 group-hover:text-cyan-400 transition-colors" />
      </div>
    </Link>
  );
}

export default function ProfileRivals({
  playerName,
  games,
  avatarMap,
  isMine,
}: {
  playerName: string;
  /** The viewer owns this profile, so say "your". */
  isMine: boolean;
  games: HistoricalGame[];
  avatarMap: Record<string, string>;
}) {
  const { best, nemesis } = useMemo(() => computePlayerRivals(games, playerName), [games, playerName]);

  // Case-insensitive, like the server's own avatarMap lookups — the map's
  // keys are stored names, which don't always match an opponent's casing.
  const avatarFor = (name: string) => {
    const key = Object.keys(avatarMap).find((n) => n.toLowerCase() === name.toLowerCase());
    return key ? avatarMap[key] : undefined;
  };

  return (
    <section
      className="rise-in bg-white/5 backdrop-blur-xl border border-white/10 rounded-2xl p-4 md:p-5"
    >
      <div className="flex items-center justify-between gap-2 mb-3">
        <div className="flex items-center gap-2">
          <div className="p-1.5 rounded-lg bg-cyan-400/10 border border-cyan-400/30 shrink-0">
            <Swords size={14} className="text-cyan-400" />
          </div>
          <h2 className="text-sm md:text-base font-black tracking-widest uppercase">Rivals</h2>
        </div>
        <span aria-hidden="true" className="h-px flex-1 bg-gradient-to-r from-white/15 to-transparent" />
        <Link
          href={rivalsHref(playerName)}
          className="shrink-0 inline-flex min-h-11 items-center -my-3.5 px-2 -mx-2 text-xs font-bold tracking-widest uppercase text-white/60 hover:text-cyan-400 transition-colors"
        >
          Compare →
        </Link>
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 md:gap-3">
        <RivalTile player={playerName} isMine={isMine} record={best} kind="best" avatarUrl={best ? avatarFor(best.opponent) : undefined} />
        <RivalTile player={playerName} isMine={isMine} record={nemesis} kind="nemesis" avatarUrl={nemesis ? avatarFor(nemesis.opponent) : undefined} />
      </div>
      <p className="text-sm text-white/60 mt-2">{isMine ? "Your net on the nights you both played." : `${playerName}'s net on the nights they both played.`}</p>
    </section>
  );
}
