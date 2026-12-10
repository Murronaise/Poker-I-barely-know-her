"use client";

// Home-page "Season race": who is leading the current quarter, with the top
// three and how many days are left. Pass the effective games list (any
// order). Renders a skeleton while `loading`, and nothing if the quarter has
// no games yet.
//
// Not wired into src/app/page.tsx yet:
//   <SeasonRace games={games} loading={!loaded} />

import Link from "next/link";
import { motion } from "framer-motion";
import { Trophy, ArrowRight } from "lucide-react";
import { SkeletonCard } from "@/components/Skeleton";
import { formatMoney } from "@/lib/money";
import { currentSeasonIds, computeSeason, parseSeasonId, MIN_NIGHTS_FOR_CHAMPION } from "@/lib/seasons";
import type { HistoricalGame } from "@/lib/historical-games";

function daysLeft(end: string, now: Date): number {
  const [y, m, d] = end.split("-").map(Number);
  const todayKey = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/London" }).format(now);
  const [ty, tm, td] = todayKey.split("-").map(Number);
  return Math.max(0, Math.round((Date.UTC(y, m - 1, d) - Date.UTC(ty, tm - 1, td)) / 86_400_000));
}

export default function SeasonRace({
  games,
  loading = false,
  now = new Date(),
}: {
  games: HistoricalGame[];
  loading?: boolean;
  now?: Date;
}) {
  if (loading) return <SkeletonCard lines={3} />;

  const season = parseSeasonId(currentSeasonIds(now).quarter);
  if (!season) return null;
  const result = computeSeason(games, season, now);
  if (result.standings.length === 0) return null;

  const top = result.standings.slice(0, 3);
  const left = daysLeft(season.end, now);
  const leaderNet = top[0].net;

  return (
    <motion.div
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.35, ease: "easeOut" }}
    >
      <Link
        href={`/leaderboards?season=${season.id}`}
        aria-label={`Season race, ${season.label}. Open the standings.`}
        className="block bg-white/5 backdrop-blur-xl border border-white/10 hover:border-[#39FF14]/40 hover:shadow-[0_0_20px_rgba(57,255,20,0.2)] rounded-2xl p-4 transition-all focus:outline-none focus-visible:ring-2 focus-visible:ring-[#39FF14]/60"
      >
        <div className="flex items-center gap-2 mb-3">
          <div className="p-1.5 rounded-lg bg-[#39FF14]/10 border border-[#39FF14]/30 shrink-0">
            <Trophy size={14} className="text-[#39FF14]" />
          </div>
          <div className="min-w-0">
            <p className="text-sm font-black tracking-widest uppercase truncate">Season race</p>
            <p className="text-[10px] font-bold tracking-widest uppercase text-white/40 truncate">
              {season.label}{season.months ? ` · ${season.months}` : ""} · {left} day{left === 1 ? "" : "s"} left
            </p>
          </div>
          <ArrowRight size={14} className="ml-auto text-white/40 shrink-0" aria-hidden="true" />
        </div>
        <ol className="space-y-1.5">
          {top.map((row, i) => (
            <motion.li
              key={row.player}
              initial={{ opacity: 0, x: -8 }}
              animate={{ opacity: 1, x: 0 }}
              transition={{ duration: 0.25, delay: 0.1 + i * 0.06 }}
              className="flex items-center gap-2 text-sm"
            >
              <span className="w-5 text-white/40 font-black tabular-nums">#{row.rank}</span>
              <span className="flex-1 min-w-0 truncate font-bold">{row.player}</span>
              {i === 0 && row.eligible && row.net > 0 && (
                <span className="text-[10px] font-black tracking-widest uppercase text-[#39FF14]">Leading</span>
              )}
              <span
                className={`font-black tabular-nums ${row.net >= 0 ? "text-[#39FF14]" : "text-red-400"}`}
              >
                {formatMoney(row.net, { signed: true })}
              </span>
            </motion.li>
          ))}
        </ol>
        {top.length > 1 && (
          <p className="text-[10px] text-white/30 mt-2 tabular-nums">
            {formatMoney(leaderNet - top[1].net)} clear of 2nd · min {MIN_NIGHTS_FOR_CHAMPION} nights to lead
          </p>
        )}
      </Link>
    </motion.div>
  );
}
