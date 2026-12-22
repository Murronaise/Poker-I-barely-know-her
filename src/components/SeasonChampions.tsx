"use client";

// Recap section: the year champion plus each quarter's champion.

import Link from "next/link";
import { motion, useReducedMotion } from "framer-motion";
import { Trophy, Crown } from "lucide-react";
import PlayerAvatar from "@/components/PlayerAvatar";
import { formatMoney } from "@/lib/money";
import type { SeasonChampionEntry } from "@/lib/seasons";
import { HatRoom } from "@/components/festive/Festive";

function profileHref(name: string) {
  return `/profile/${encodeURIComponent(name.toLowerCase().replace(/ /g, "-"))}`;
}

export default function SeasonChampions({
  year,
  quarters,
  avatarMap,
}: {
  year: SeasonChampionEntry;
  quarters: SeasonChampionEntry[];
  avatarMap: Record<string, string>;
}) {
  const reduce = useReducedMotion();
  if (!year.champion && quarters.every((q) => !q.champion)) return null;

  return (
    <motion.section
      aria-label="Season champions"
      initial={reduce ? false : { opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: reduce ? 0 : 0.35, ease: "easeOut" }}
      className="mb-10"
    >
      {/* Chapter header */}
      <div className="flex items-center gap-3 mb-4">
        <div className="p-2.5 rounded-xl bg-yellow-400/10 border border-yellow-400/40 shrink-0">
          <Trophy size={18} className="text-yellow-400" />
        </div>
        <div className="min-w-0">
          <p className="text-xs font-black tracking-[0.2em] uppercase text-yellow-400/80">The crowning</p>
          <h2 className="text-xl md:text-3xl font-black tracking-tight uppercase leading-none mt-1">
            Season champions
          </h2>
        </div>
      </div>

      {year.champion && (
        <Link
          href={profileHref(year.champion.player)}
          className="group relative mb-4 block overflow-hidden rounded-3xl p-[1.5px] bg-gradient-to-br from-yellow-300 via-yellow-500/40 to-[#39FF14]/60 transition-all hover:-translate-y-0.5 hover:shadow-[0_0_36px_rgba(250,204,21,0.35)] focus:outline-none focus-visible:ring-2 focus-visible:ring-yellow-400/60"
        >
          <div className="relative overflow-hidden rounded-[calc(1.5rem-1.5px)] bg-[#0E1117]/90 bg-gradient-to-br from-yellow-400/20 via-transparent to-[#39FF14]/10 backdrop-blur-xl p-5 md:p-7">
            {/* Oversized watermark crown */}
            <Crown
              aria-hidden
              className="pointer-events-none absolute -right-6 -bottom-8 text-yellow-400/10 rotate-12"
              size={180}
            />
            <div className="relative flex items-center gap-2 mb-4">
              <Crown size={16} className="text-yellow-400" />
              <p className="text-xs font-black tracking-widest uppercase text-yellow-400 truncate">
                {year.label} {year.finished ? "champion" : "leader"}
              </p>
            </div>
            <HatRoom className="h-3" />
            <div className="relative flex items-center gap-4 min-w-0">
              <PlayerAvatar
                festiveHat="gold"
                name={year.champion.player}
                avatarUrl={avatarMap[year.champion.player]}
                size={80}
                className="rounded-full border-2 border-yellow-400/70 shadow-[0_0_24px_rgba(250,204,21,0.35)] shrink-0"
              />
              <div className="min-w-0 flex-1">
                <p className="text-2xl md:text-4xl font-black text-white truncate leading-tight">
                  {year.champion.player}
                </p>
                <p className="text-3xl md:text-5xl font-black tabular-nums text-yellow-400 leading-none mt-1 drop-shadow-[0_0_18px_rgba(250,204,21,0.35)]">
                  {formatMoney(year.champion.net, { signed: true })}
                </p>
                <p className="text-xs text-white/65 tabular-nums mt-1.5">
                  over {year.champion.nights} nights
                </p>
              </div>
            </div>
          </div>
        </Link>
      )}

      {quarters.length > 0 && (
        <div className="relative">
          {/* Season rail joining the quarters */}
          <div
            aria-hidden
            className="hidden md:block absolute left-4 right-4 top-1/2 h-px bg-gradient-to-r from-[#39FF14]/0 via-[#39FF14]/40 to-cyan-400/0"
          />
          <div className="relative grid grid-cols-2 md:grid-cols-4 gap-2 md:gap-3">
            {quarters.map((q, i) => (
              <motion.div
                key={q.id}
                initial={reduce ? false : { opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: reduce ? 0 : 0.25, delay: reduce ? 0 : 0.1 + i * 0.05 }}
              >
                {q.champion ? (
                  <Link
                    href={profileHref(q.champion.player)}
                    className="group relative block h-full overflow-hidden bg-white/5 backdrop-blur-xl border border-white/10 hover:border-[#39FF14]/50 hover:shadow-[0_0_20px_rgba(57,255,20,0.2)] rounded-2xl p-3 transition-all focus:outline-none focus-visible:ring-2 focus-visible:ring-[#39FF14]/60"
                  >
                    <span
                      aria-hidden
                      className="pointer-events-none absolute -right-1 -top-3 text-5xl font-black text-white/[0.06] tabular-nums select-none"
                    >
                      {q.label}
                    </span>
                    <p className="relative text-xs font-black tracking-widest uppercase text-white/60 truncate">
                      {q.label}{q.months ? ` · ${q.months}` : ""}
                    </p>
                    <div className="relative flex items-center gap-2 mt-2">
                      <PlayerAvatar
                        name={q.champion.player}
                        avatarUrl={avatarMap[q.champion.player]}
                        size={32}
                        className="rounded-full border border-[#39FF14]/40 shrink-0"
                      />
                      <p className="font-black text-sm truncate">{q.champion.player}</p>
                    </div>
                    <p className="relative text-lg font-black tabular-nums text-[#39FF14] leading-none mt-2.5">
                      {formatMoney(q.champion.net, { signed: true })}
                    </p>
                    <p className="relative text-xs font-bold tracking-wider uppercase text-white/55 mt-1">
                      {q.finished ? "champion" : "leading"}
                    </p>
                  </Link>
                ) : (
                  <div className="h-full bg-white/[0.03] border border-dashed border-white/10 rounded-2xl p-3">
                    <p className="text-xs font-black tracking-widest uppercase text-white/60 truncate">
                      {q.label}{q.months ? ` · ${q.months}` : ""}
                    </p>
                    <p className="text-xs text-white/60 mt-2">No champion</p>
                  </div>
                )}
              </motion.div>
            ))}
          </div>
        </div>
      )}
    </motion.section>
  );
}
