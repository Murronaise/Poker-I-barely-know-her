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
}: {
  player: string;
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
      <div className="bg-black/30 border border-white/5 rounded-xl p-3 flex items-center gap-3 min-h-[76px]">
        <Icon size={18} className="text-white/20 shrink-0" />
        <div className="min-w-0">
          <p className="text-xs font-bold tracking-widest uppercase text-white/40">{label}</p>
          <p className="text-sm text-white/50">{best ? "No profitable rivalry yet" : "Nobody has your number"}</p>
        </div>
      </div>
    );
  }
  return (
    <Link
      href={rivalsHref(player, record.opponent)}
      className={`group bg-black/30 border border-white/5 rounded-xl p-3 flex items-center gap-3 transition-all ${
        best
          ? "hover:border-[#39FF14]/40 hover:shadow-[0_0_20px_rgba(57,255,20,0.2)]"
          : "hover:border-red-400/40 hover:shadow-[0_0_20px_rgba(248,113,113,0.2)]"
      }`}
    >
      <PlayerAvatar
        name={record.opponent}
        avatarUrl={avatarUrl}
        size={48}
        className="rounded-full border border-white/10 shrink-0"
      />
      <div className="flex-1 min-w-0">
        <p className="text-xs font-bold tracking-widest uppercase text-white/40 flex items-center gap-1">
          <Icon size={11} className={accent} /> {label}
        </p>
        <p className="text-base font-bold text-white/90 truncate">{record.opponent}</p>
        <p className="text-xs text-white/40 tabular-nums">
          {record.sharedGames} shared · ahead {record.ahead}–{record.behind}
        </p>
      </div>
      <div className="text-right shrink-0">
        <p className={`text-lg font-black tabular-nums ${accent}`}>{formatCurrency(record.net, true)}</p>
        <ChevronRight size={14} className="ml-auto text-white/20 group-hover:text-[#39FF14] transition-colors" />
      </div>
    </Link>
  );
}

export default function ProfileRivals({
  playerName,
  games,
  avatarMap,
}: {
  playerName: string;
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
          <div className="p-1.5 rounded-lg bg-[#39FF14]/10 border border-[#39FF14]/30 shrink-0">
            <Swords size={14} className="text-[#39FF14]" />
          </div>
          <h2 className="text-sm md:text-base font-black tracking-widest uppercase">Rivals</h2>
        </div>
        <Link
          href={rivalsHref(playerName)}
          className="text-xs font-bold tracking-widest uppercase text-white/50 hover:text-[#39FF14] transition-colors"
        >
          Compare →
        </Link>
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 md:gap-3">
        <RivalTile player={playerName} record={best} kind="best" avatarUrl={best ? avatarFor(best.opponent) : undefined} />
        <RivalTile player={playerName} record={nemesis} kind="nemesis" avatarUrl={nemesis ? avatarFor(nemesis.opponent) : undefined} />
      </div>
      <p className="text-xs text-white/50 mt-2">Your net in the games you both played.</p>
    </section>
  );
}
