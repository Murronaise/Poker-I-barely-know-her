"use client";

// "Season standings" table shown at the top of the leaderboards when a season
// is selected. Row 1 carries a "Champion" badge once the season is over, or
// "Leading" while it's still in progress (only if that player has played
// enough nights to qualify; see MIN_NIGHTS_FOR_CHAMPION).

import Link from "next/link";
import { motion } from "framer-motion";
import { Trophy, Crown } from "lucide-react";
import PlayerAvatar from "@/components/PlayerAvatar";
import PlayerTagline from "@/components/PlayerTagline";
import { formatMoney } from "@/lib/money";
import { MIN_NIGHTS_FOR_CHAMPION, type SeasonResult } from "@/lib/seasons";

export default function SeasonStandings({
  result,
  avatarMap,
  taglineMap = {},
}: {
  result: SeasonResult;
  avatarMap: Record<string, string>;
  taglineMap?: Record<string, string>;
}) {
  const { season, standings, champion, finished, gameCount } = result;
  const badge = finished ? "Champion" : "Leading";

  return (
    <motion.section
      aria-label={`${season.label} standings`}
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.35, ease: "easeOut" }}
      className="bg-white/5 backdrop-blur-xl border border-white/10 rounded-2xl mb-4 shrink-0 overflow-hidden"
    >
      <header className="flex items-center justify-between gap-3 px-4 py-3 border-b border-white/10 bg-black/20">
        <div className="flex items-center gap-2 min-w-0">
          <div className="p-1.5 rounded-lg bg-[#39FF14]/10 border border-[#39FF14]/30 shrink-0">
            <Trophy size={14} className="text-[#39FF14]" />
          </div>
          <div className="min-w-0">
            <h2 className="text-sm md:text-base font-black tracking-widest uppercase truncate">
              Season standings
            </h2>
            <p className="text-xs text-white/40 truncate">
              {season.label}{season.months ? ` · ${season.months}` : ""} · {gameCount} night{gameCount === 1 ? "" : "s"}
              {finished ? " · finished" : " · in progress"}
            </p>
          </div>
        </div>
        <p className="hidden sm:block text-xs font-bold tracking-widest uppercase text-white/50 text-right shrink-0">
          Net profit · min {MIN_NIGHTS_FOR_CHAMPION} nights to {finished ? "win" : "lead"}
        </p>
      </header>

      {standings.length === 0 ? (
        <p className="px-4 py-6 text-sm text-white/40">No games in this season yet.</p>
      ) : (
        <>
          <div
            role="row"
            className="hidden md:grid grid-cols-12 gap-3 px-4 py-2 border-b border-white/10 text-xs font-bold text-white/40 uppercase tracking-widest"
          >
            <div className="col-span-1 text-center">#</div>
            <div className="col-span-5">Player</div>
            <div className="col-span-1 text-center">Nights</div>
            <div className="col-span-1 text-center">Wins</div>
            <div className="col-span-2 text-right">Best night</div>
            <div className="col-span-2 text-right">Net</div>
          </div>
          <div className="divide-y divide-white/5">
            {standings.map((row, i) => {
              const isChampion = champion?.player === row.player;
              const href = `/profile/${encodeURIComponent(row.player.toLowerCase().replace(/ /g, "-"))}`;
              const netColor = row.net >= 0 ? "text-[#39FF14]" : "text-red-400";
              return (
                <motion.div
                  key={row.player}
                  initial={{ opacity: 0, x: -8 }}
                  animate={{ opacity: 1, x: 0 }}
                  transition={{ duration: 0.25, delay: Math.min(i, 8) * 0.04 }}
                >
                  <Link
                    href={href}
                    aria-label={`Rank ${row.rank}: ${row.player}, net ${formatMoney(row.net, { signed: true })}, ${row.nights} nights${isChampion ? `, ${badge}` : ""}`}
                    className={`group block focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#39FF14]/60 hover:bg-white/5 transition-colors ${
                      isChampion ? "bg-[#39FF14]/[0.04] shadow-[inset_0_0_30px_rgba(57,255,20,0.06)]" : ""
                    }`}
                  >
                    {/* Mobile */}
                    <div className="md:hidden flex items-center gap-3 px-4 py-3 min-h-[60px]">
                      <span className="w-7 text-center text-base font-black text-white/50 tabular-nums shrink-0">
                        {isChampion ? <Crown size={16} className="text-yellow-400 inline" /> : `#${row.rank}`}
                      </span>
                      <PlayerAvatar
                        name={row.player}
                        avatarUrl={avatarMap[row.player]}
                        size={40}
                        className="rounded-full border border-white/10 shrink-0"
                      />
                      <div className="flex-1 min-w-0">
                        <p className="font-bold text-sm truncate group-hover:text-[#39FF14] transition-colors">
                          {row.player}
                        </p>
                        <PlayerTagline text={taglineMap[row.player]} />
                        <p className="text-xs text-white/40 tabular-nums">
                          {row.nights} night{row.nights === 1 ? "" : "s"} · {row.wins} win{row.wins === 1 ? "" : "s"}
                          <span className="block">best {formatMoney(row.bestNight, { signed: true })}</span>
                        </p>
                      </div>
                      <div className="flex flex-col items-end shrink-0 gap-1">
                        <span className={`font-black text-base tabular-nums ${netColor}`}>
                          {formatMoney(row.net, { signed: true })}
                        </span>
                        {isChampion && <Badge label={badge} />}
                      </div>
                    </div>

                    {/* Tablet+ */}
                    <div className="hidden md:grid grid-cols-12 gap-3 px-4 py-3 items-center min-h-[56px]">
                      <div className="col-span-1 text-center font-black text-white/40 tabular-nums">
                        {isChampion ? <Crown size={16} className="text-yellow-400 inline" /> : `#${row.rank}`}
                      </div>
                      <div className="col-span-5 flex items-center gap-3 min-w-0">
                        <PlayerAvatar
                          name={row.player}
                          avatarUrl={avatarMap[row.player]}
                          size={40}
                          className="rounded-full border border-white/10 group-hover:border-[#39FF14]/50 transition-colors shrink-0"
                        />
                        <div className="min-w-0">
                          <span className="block font-bold truncate group-hover:text-[#39FF14] transition-colors">
                            {row.player}
                          </span>
                          <PlayerTagline text={taglineMap[row.player]} />
                        </div>
                        {isChampion && <Badge label={badge} />}
                      </div>
                      <div className="col-span-1 text-center text-white/70 font-semibold tabular-nums">{row.nights}</div>
                      <div className="col-span-1 text-center text-white/70 font-semibold tabular-nums">{row.wins}</div>
                      <div className="col-span-2 text-right text-white/70 font-semibold tabular-nums">
                        {formatMoney(row.bestNight, { signed: true })}
                      </div>
                      <div className={`col-span-2 text-right font-black text-lg tabular-nums ${netColor}`}>
                        {formatMoney(row.net, { signed: true })}
                      </div>
                    </div>
                  </Link>
                </motion.div>
              );
            })}
          </div>
        </>
      )}
    </motion.section>
  );
}

function Badge({ label }: { label: string }) {
  return (
    <span className="inline-flex items-center gap-1 shrink-0 rounded-full border border-[#39FF14]/50 bg-[#39FF14]/10 px-2 py-0.5 text-xs font-black tracking-widest uppercase text-[#39FF14] shadow-[0_0_12px_rgba(57,255,20,0.25)]">
      <Trophy size={10} aria-hidden="true" />
      {label}
    </span>
  );
}
