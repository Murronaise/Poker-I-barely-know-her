"use client";

// Home-page "Season race": who is leading the current quarter, with the top
// three and how many days are left. Pass the effective games list (any
// order). Renders a skeleton while `loading`, and nothing if the quarter has
// no games yet.
//
// Used by the home dashboard (components/home/Dashboard.tsx); the wrapper
// there gives the card its CSS entrance.

import Link from "next/link";
import type { CSSProperties } from "react";
import { Trophy, ArrowRight, Crown, Medal } from "lucide-react";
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
  // Share of the quarter already played, for the thin progress rail.
  const [sy, sm, sd] = season.start.split("-").map(Number);
  const [ey, em, ed] = season.end.split("-").map(Number);
  const totalDays = Math.round((Date.UTC(ey, em - 1, ed) - Date.UTC(sy, sm - 1, sd)) / 86_400_000) + 1;
  const elapsedPct = Math.min(100, Math.max(0, ((totalDays - left) / totalDays) * 100));

  return (
    <div>
      <Link
        href={`/leaderboards?season=${season.id}`}
        aria-label={`Season race, ${season.label}. Open the standings.`}
        className="group relative block overflow-hidden backdrop-blur-xl border border-yellow-400/20 hover:border-yellow-400/50 shadow-[0_4px_20px_rgba(0,0,0,0.3),inset_0_1px_0_rgba(255,255,255,0.06)] hover:shadow-[0_0_24px_rgba(250,204,21,0.25),inset_0_1px_0_rgba(255,255,255,0.08)] rounded-2xl p-4 transition-all duration-300 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#39FF14]/60"
        style={{
          background:
            "radial-gradient(120% 90% at 0% 0%, rgba(250,204,21,0.12) 0%, rgba(250,204,21,0.03) 45%, transparent 70%), linear-gradient(160deg, rgba(255,255,255,0.07), rgba(255,255,255,0.02))",
        }}
      >
        {/* Gold foil edge along the top, matching the award plaques */}
        <div
          aria-hidden
          className="absolute top-0 inset-x-0 h-[2px] pointer-events-none"
          style={{ background: "linear-gradient(90deg, transparent, rgba(250,204,21,0.9) 30%, rgba(255,255,255,0.85) 50%, rgba(250,204,21,0.9) 70%, transparent)" }}
        />
        {/* Oversized trophy watermark */}
        <Trophy
          aria-hidden
          size={120}
          strokeWidth={1}
          className="absolute -right-6 -bottom-8 -rotate-12 pointer-events-none text-yellow-400/[0.06] transition-transform duration-700 group-hover:-rotate-6"
        />
        <div className="relative flex items-center gap-2 mb-2">
          <div className="p-1.5 rounded-lg bg-yellow-400/10 border border-yellow-400/35 shrink-0">
            <Trophy size={14} className="text-yellow-400" aria-hidden />
          </div>
          <div className="min-w-0">
            <p className="text-sm font-black tracking-widest uppercase truncate">Season race</p>
            <p className="text-xs font-bold tracking-widest uppercase text-white/55 truncate">
              {season.label}{season.months ? ` · ${season.months}` : ""} · {left} day{left === 1 ? "" : "s"} left
            </p>
          </div>
          <ArrowRight size={14} className="ml-auto text-white/55 shrink-0 transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
        </div>
        {/* How far through the quarter we are */}
        <div aria-hidden className="relative h-1 rounded-full bg-white/10 overflow-hidden mb-3">
          <div
            className="h-full rounded-full bg-gradient-to-r from-yellow-400/60 to-yellow-300 shadow-[0_0_8px_rgba(250,204,21,0.6)]"
            style={{ width: `${elapsedPct}%` }}
          />
        </div>
        <ol className="relative space-y-1">
          {top.map((row, i) => (
            <li
              key={row.player}
              style={{ "--rise-delay": `${220 + i * 60}ms` } as CSSProperties}
              className={`rise-in flex items-center gap-2 text-sm rounded-lg px-1.5 py-1 -mx-1.5 ${i === 0 ? "bg-gradient-to-r from-yellow-400/[0.12] to-transparent" : ""}`}
            >
              <span className="w-5 flex items-center justify-center shrink-0" role="img" aria-label={`Rank ${row.rank}`}>
                {row.rank === 1 ? (
                  <Crown size={16} className="text-yellow-400 drop-shadow-[0_0_12px_rgba(250,204,21,0.7)]" aria-hidden="true" />
                ) : row.rank === 2 ? (
                  <Medal size={16} className="text-cyan-400" aria-hidden="true" />
                ) : row.rank === 3 ? (
                  <Medal size={16} className="text-orange-400" aria-hidden="true" />
                ) : (
                  <span className="text-white/55 font-black tabular-nums">#{row.rank}</span>
                )}
              </span>
              <span className="flex-1 min-w-0 truncate font-bold">{row.player}</span>
              {i === 0 && row.eligible && row.net > 0 && (
                <span className="text-xs font-black tracking-widest uppercase text-[#39FF14]">Leading</span>
              )}
              <span
                className={`font-black tabular-nums ${row.net >= 0 ? "text-[#39FF14]" : "text-red-400"}`}
              >
                {formatMoney(row.net, { signed: true })}
              </span>
            </li>
          ))}
        </ol>
        {top.length > 1 && (
          <p className="relative text-xs text-white/60 mt-2 tabular-nums">
            {formatMoney(leaderNet - top[1].net)} clear of 2nd · min {MIN_NIGHTS_FOR_CHAMPION} nights to lead
          </p>
        )}
      </Link>
    </div>
  );
}
