"use client";

// Recap section: the year champion plus each quarter's champion.

import Link from "next/link";
import { motion } from "framer-motion";
import { Trophy, Crown } from "lucide-react";
import PlayerAvatar from "@/components/PlayerAvatar";
import { formatMoney } from "@/lib/money";
import type { SeasonChampionEntry } from "@/lib/seasons";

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
  if (!year.champion && quarters.every((q) => !q.champion)) return null;

  return (
    <motion.section
      aria-label="Season champions"
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.35, ease: "easeOut" }}
      className="mb-6"
    >
      <div className="flex items-center gap-2 mb-3">
        <div className="p-1.5 rounded-lg bg-[#39FF14]/10 border border-[#39FF14]/30 shrink-0">
          <Trophy size={14} className="text-[#39FF14]" />
        </div>
        <h2 className="text-xs font-black tracking-widest uppercase text-white/70">Season champions</h2>
      </div>

      {year.champion && (
        <Link
          href={profileHref(year.champion.player)}
          className="group mb-3 rounded-2xl border border-yellow-400/40 bg-gradient-to-br from-yellow-400/20 to-[#39FF14]/10 backdrop-blur-xl p-4 flex items-center gap-4 transition-all hover:-translate-y-0.5 hover:shadow-[0_0_24px_rgba(250,204,21,0.25)] focus:outline-none focus-visible:ring-2 focus-visible:ring-yellow-400/60"
        >
          <PlayerAvatar
            name={year.champion.player}
            avatarUrl={avatarMap[year.champion.player]}
            size={64}
            className="rounded-full border-2 border-yellow-400/50 shrink-0"
          />
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-1.5 mb-1">
              <Crown size={16} className="text-yellow-400" />
              <p className="text-[10px] font-black tracking-widest uppercase text-yellow-400 truncate">
                {year.name} {year.finished ? "champion" : "leader"}
              </p>
            </div>
            <p className="text-lg md:text-xl font-black text-white truncate">{year.champion.player}</p>
            <p className="text-xs text-white/60 tabular-nums">
              {formatMoney(year.champion.net, { signed: true })} over {year.champion.nights} nights
            </p>
          </div>
        </Link>
      )}

      {quarters.length > 0 && (
        <div className="grid grid-cols-2 md:grid-cols-4 gap-2 md:gap-3">
          {quarters.map((q, i) => (
            <motion.div
              key={q.id}
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.25, delay: 0.1 + i * 0.05 }}
            >
              {q.champion ? (
                <Link
                  href={profileHref(q.champion.player)}
                  className="block h-full bg-white/5 backdrop-blur-xl border border-white/10 hover:border-[#39FF14]/50 hover:shadow-[0_0_20px_rgba(57,255,20,0.2)] rounded-xl p-3 transition-all focus:outline-none focus-visible:ring-2 focus-visible:ring-[#39FF14]/60"
                >
                  <p className="text-[10px] font-black tracking-widest uppercase text-white/40 truncate">
                    {q.label.split(" ")[0]} · {q.name.split(" ")[0]}
                  </p>
                  <div className="flex items-center gap-2 mt-1.5">
                    <PlayerAvatar
                      name={q.champion.player}
                      avatarUrl={avatarMap[q.champion.player]}
                      size={32}
                      className="rounded-full border border-white/10 shrink-0"
                    />
                    <p className="font-black text-sm truncate">{q.champion.player}</p>
                  </div>
                  <p className="text-xs tabular-nums text-[#39FF14] font-bold mt-1.5">
                    {formatMoney(q.champion.net, { signed: true })}
                    <span className="text-white/40 font-semibold">
                      {" "}· {q.finished ? "champion" : "leading"}
                    </span>
                  </p>
                </Link>
              ) : (
                <div className="h-full bg-white/[0.03] border border-white/5 rounded-xl p-3">
                  <p className="text-[10px] font-black tracking-widest uppercase text-white/30 truncate">
                    {q.label.split(" ")[0]} · {q.name.split(" ")[0]}
                  </p>
                  <p className="text-xs text-white/30 mt-2">No champion</p>
                </div>
              )}
            </motion.div>
          ))}
        </div>
      )}
    </motion.section>
  );
}
