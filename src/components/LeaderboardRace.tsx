"use client";

import Link from "next/link";
import { motion, useReducedMotion } from "framer-motion";
import { ArrowDownRight, ArrowUpRight, Crown } from "lucide-react";
import PlayerAvatar from "@/components/PlayerAvatar";
import PlayerTagline from "@/components/PlayerTagline";
import CountUpNumber from "@/components/CountUpNumber";
import type { LeaderboardRow } from "@/lib/leaderboard-data";
import { isNegativeFormatted } from "@/lib/money";

/** "−£10.00" → -10, "75%" → 75, "3 nights" → 3. */
function amount(value: string): number {
  const size = Number(value.replace(/[^0-9.]/g, "")) || 0;
  return isNegativeFormatted(value) ? -size : size;
}

/**
 * A board drawn as a race: each player's photo sits where their number falls
 * on a shared scale that always includes zero, so the gaps between players
 * show as well as the order. Rows arrive ranked.
 */
export default function LeaderboardRace({
  rows,
  avatarMap,
  taglineMap,
  metricLabel,
}: {
  rows: LeaderboardRow[];
  avatarMap: Record<string, string | null | undefined>;
  taglineMap: Record<string, string | null | undefined>;
  metricLabel: string;
}) {
  const reduceMotion = useReducedMotion();
  const values = rows.map((r) => amount(r.value));
  const low = Math.min(0, ...values);
  const span = Math.max(0, ...values) - low || 1;
  const zero = ((0 - low) / span) * 100;

  return (
    <ol
      aria-label={`${metricLabel} standings`}
      className="shrink-0 mb-4 rounded-2xl border border-white/10 bg-white/5 backdrop-blur-xl overflow-hidden divide-y divide-white/5"
    >
      {rows.map((row, i) => {
        const v = values[i];
        const at = ((v - low) / span) * 100;
        const negative = v < 0;
        const leader = row.rank === 1;
        const tone = negative ? "#f87171" : "#39FF14";
        const trend = row.trendDirection === "up" ? "trending up" : row.trendDirection === "down" ? "trending down" : "";
        const delay = i * 0.06;
        return (
          <li key={row.player}>
            <Link
              href={`/profile/${encodeURIComponent(row.player.toLowerCase().replace(/ /g, "-"))}`}
              aria-label={`Rank ${row.rank}: ${row.player}, ${metricLabel} ${row.value}, win rate ${row.winRate}, ${row.sessions} games${trend ? `, ${trend}` : ""}`}
              className={`group flex items-center gap-2 md:gap-4 px-3 md:px-4 min-h-[60px] py-1.5 transition-colors hover:bg-white/5 focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#39FF14]/60 ${leader ? "bg-yellow-400/[0.07]" : ""}`}
            >
              <div className="w-[68px] min-[360px]:w-[80px] md:w-48 shrink-0">
                <p className={`flex items-center gap-1 text-[13px] md:text-base font-black ${leader ? "text-yellow-400" : "text-white"}`}>
                  <span className="truncate group-hover:text-[#39FF14] transition-colors">
                    {row.rank}. {row.player}
                  </span>
                  {leader && <Crown size={12} aria-hidden="true" className="hidden md:block shrink-0 fill-yellow-400" />}
                </p>
                <PlayerTagline text={taglineMap[row.player]} />
                <p className="flex items-center gap-1 text-[11px] md:text-xs font-semibold text-white/40 tabular-nums whitespace-nowrap">
                  <span className="hidden md:inline">{row.winRate} win · </span>
                  {row.sessions} {row.sessions === 1 ? "game" : "games"}
                  {row.trendDirection === "up" && <ArrowUpRight size={12} aria-hidden="true" className="text-[#39FF14]" />}
                  {row.trendDirection === "down" && <ArrowDownRight size={12} aria-hidden="true" className="text-red-400" />}
                </p>
              </div>

              {/* The track is inset by half a photo so both ends stay inside it. */}
              <div aria-hidden="true" className="relative flex-1 self-stretch min-w-0 mx-[17px]">
                <span className="absolute -inset-y-1.5 w-px bg-white/25" style={{ left: `${zero}%` }} />
                <motion.span
                  initial={reduceMotion ? false : { scaleX: 0 }}
                  animate={{ scaleX: 1 }}
                  transition={{ duration: 0.6, delay, ease: "easeOut" }}
                  className="absolute top-1/2 -mt-0.5 h-1 rounded-full"
                  style={{
                    left: `${Math.min(zero, at)}%`,
                    width: `${Math.abs(at - zero)}%`,
                    originX: negative ? 1 : 0,
                    background: `linear-gradient(${negative ? 270 : 90}deg, transparent, ${tone})`,
                  }}
                />
                <motion.span
                  initial={reduceMotion ? false : { left: `${zero}%` }}
                  animate={{ left: `${at}%` }}
                  transition={{ duration: 0.6, delay, ease: "easeOut" }}
                  className="absolute top-1/2 -mt-[17px] -ml-[17px] h-[34px] w-[34px]"
                >
                  <PlayerAvatar
                    name={row.player}
                    avatarUrl={avatarMap[row.player]}
                    size={34}
                    className={`rounded-full border-2 ${
                      leader
                        ? "border-yellow-400 shadow-[0_0_14px_rgba(250,204,21,0.6)]"
                        : negative
                          ? "border-red-400"
                          : "border-[#39FF14]"
                    }`}
                  />
                </motion.span>
              </div>

              <span
                className={`w-[64px] min-[360px]:w-[70px] md:w-28 shrink-0 text-right text-[13px] md:text-lg font-black tabular-nums whitespace-nowrap ${negative ? "text-red-400" : "text-[#39FF14]"}`}
              >
                <CountUpNumber text={row.value} />
              </span>
            </Link>
          </li>
        );
      })}
    </ol>
  );
}
