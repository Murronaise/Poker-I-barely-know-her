"use client";

// "Season standings" table shown at the top of the leaderboards when a season
// is selected. Row 1 carries a "Champion" badge once the season is over, or
// "Leading" while it's still in progress (only if that player has played
// enough nights to qualify; see MIN_NIGHTS_FOR_CHAMPION).
//
// Drawn as a trophy plaque: a season "date stub" on the header, a gold
// title plate for the champion/leader, and medal coins down the rank column.

import Link from "next/link";
import { motion } from "framer-motion";
import { Trophy, Crown } from "lucide-react";
import PlayerAvatar from "@/components/PlayerAvatar";
import PlayerTagline from "@/components/PlayerTagline";
import RankMedal from "@/components/RankMedal";
import { formatMoney } from "@/lib/money";
import { MIN_NIGHTS_FOR_CHAMPION, type SeasonResult } from "@/lib/seasons";

const GOLD = "#FACC15";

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
      className="relative bg-white/5 backdrop-blur-xl border border-white/10 rounded-2xl mb-4 shrink-0 overflow-hidden shadow-[0_10px_40px_rgba(0,0,0,0.35)]"
    >
      {/* Gold foil edge */}
      <span
        aria-hidden="true"
        className="pointer-events-none absolute top-0 inset-x-6 h-px"
        style={{ background: `linear-gradient(to right, transparent, ${GOLD}cc 35%, rgba(255,255,255,0.5) 50%, ${GOLD}cc 65%, transparent)` }}
      />

      <header className="flex items-stretch border-b border-white/10 bg-[linear-gradient(120deg,rgba(250,204,21,0.08),rgba(0,0,0,0.25)_55%)]">
        <div className="flex items-center gap-3 px-4 py-3 min-w-0 flex-1">
          <div
            className="w-10 h-10 rounded-full flex items-center justify-center shrink-0"
            style={{
              background: "radial-gradient(circle at 35% 30%, rgba(253,230,138,0.35), rgba(250,204,21,0.12) 60%)",
              boxShadow: "inset 0 0 0 1px rgba(250,204,21,0.5), 0 0 16px rgba(250,204,21,0.25)",
            }}
          >
            <Trophy size={18} className="text-yellow-300" />
          </div>
          <div className="min-w-0">
            <h2 className="text-sm md:text-base font-black tracking-widest uppercase truncate">
              Season standings
            </h2>
            <p className="text-xs text-white/60 truncate">
              {season.label}{season.months ? ` · ${season.months}` : ""} · {gameCount} night{gameCount === 1 ? "" : "s"}
              {finished ? " · finished" : " · in progress"}
            </p>
            <p className="hidden sm:block text-[11px] font-bold tracking-widest uppercase text-white/50 mt-0.5">
              Net profit · min {MIN_NIGHTS_FOR_CHAMPION} nights to {finished ? "win" : "lead"}
            </p>
          </div>
        </div>
        {/* Date stub behind a perforated edge */}
        <div
          aria-hidden="true"
          className="relative shrink-0 w-[72px] md:w-24 flex flex-col items-center justify-center border-l border-dashed border-white/20 bg-black/30"
        >
          <span className="absolute -left-[7px] -top-[7px] w-3.5 h-3.5 rounded-full bg-[#0E1117] border border-white/10" />
          <span className="absolute -left-[7px] -bottom-[7px] w-3.5 h-3.5 rounded-full bg-[#0E1117] border border-white/10" />
          <span className="text-xl md:text-2xl font-black leading-none text-yellow-300 drop-shadow-[0_0_8px_rgba(250,204,21,0.45)]">
            {season.quarter ? `Q${season.quarter}` : season.year}
          </span>
          <span className="mt-1 text-[11px] font-black tracking-[0.2em] uppercase text-white/60">
            {season.quarter ? season.year : "Season"}
          </span>
          <span className={`mt-1 text-[10px] font-black tracking-widest uppercase ${finished ? "text-white/55" : "text-[#39FF14]"}`}>
            {finished ? "Final" : "Live"}
          </span>
        </div>
      </header>

      {standings.length === 0 ? (
        <div className="px-4 py-8 flex flex-col items-center text-center gap-2">
          <Trophy size={26} className="text-white/15" aria-hidden="true" />
          <p className="text-sm text-white/55">No games in this season yet.</p>
        </div>
      ) : (
        <>
          {champion && <TitlePlate champion={champion} badge={badge} avatarUrl={avatarMap[champion.player]} />}
          <div
            role="row"
            className="hidden md:grid grid-cols-12 gap-3 px-4 py-2 border-b border-white/10 bg-black/20 text-xs font-bold text-white/55 uppercase tracking-widest"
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
              const rankMark = isChampion ? (
                <span
                  className="inline-flex w-7 h-7 rounded-full items-center justify-center"
                  style={{ background: "rgba(250,204,21,0.12)", boxShadow: "inset 0 0 0 1px rgba(250,204,21,0.55), 0 0 12px rgba(250,204,21,0.35)" }}
                >
                  <Crown size={15} className="text-yellow-400 fill-yellow-400" />
                </span>
              ) : (
                <RankMedal rank={row.rank} size={26} />
              );
              return (
                <motion.div
                  key={row.player}
                  initial={{ opacity: 0, x: -8 }}
                  animate={{ opacity: 1, x: 0 }}
                  transition={{ duration: 0.25, delay: Math.min(i, 8) * 0.04 }}
                  className="relative"
                >
                  {isChampion && (
                    <span
                      aria-hidden="true"
                      className="pointer-events-none absolute left-0 inset-y-0 w-[3px]"
                      style={{ background: `linear-gradient(to bottom, transparent, ${GOLD}, transparent)`, boxShadow: "0 0 10px rgba(250,204,21,0.6)" }}
                    />
                  )}
                  <Link
                    href={href}
                    aria-label={`Rank ${row.rank}: ${row.player}, net ${formatMoney(row.net, { signed: true })}, ${row.nights} nights${isChampion ? `, ${badge}` : ""}`}
                    className={`group block focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#39FF14]/60 hover:bg-white/[0.06] transition-colors ${
                      isChampion ? "bg-[linear-gradient(90deg,rgba(250,204,21,0.09),rgba(250,204,21,0.015)_60%,transparent)]" : ""
                    }`}
                  >
                    {/* Mobile */}
                    <div className="md:hidden flex items-center gap-3 px-4 py-3 min-h-[60px]">
                      <span className="w-7 flex justify-center shrink-0">{rankMark}</span>
                      <PlayerAvatar
                        name={row.player}
                        avatarUrl={avatarMap[row.player]}
                        size={40}
                        className={`rounded-full border shrink-0 ${isChampion ? "border-yellow-400/70" : "border-white/10"}`}
                      />
                      <div className="flex-1 min-w-0">
                        <p className="font-bold text-sm truncate group-hover:text-[#39FF14] transition-colors">
                          {row.player}
                        </p>
                        <PlayerTagline text={taglineMap[row.player]} />
                        <p className="text-xs text-white/55 tabular-nums">
                          {row.nights} night{row.nights === 1 ? "" : "s"} · {row.wins} win{row.wins === 1 ? "" : "s"}
                          <span className="block">best {formatMoney(row.bestNight, { signed: true })}</span>
                        </p>
                      </div>
                      <div className="flex flex-col items-end shrink-0 gap-1">
                        <span className={`font-black text-base tabular-nums ${netColor}`}>
                          {formatMoney(row.net, { signed: true })}
                        </span>
                        {isChampion && <Badge label={badge} finished={finished} />}
                      </div>
                    </div>

                    {/* Tablet+ */}
                    <div className="hidden md:grid grid-cols-12 gap-3 px-4 py-3 items-center min-h-[56px]">
                      <div className="col-span-1 flex justify-center">{rankMark}</div>
                      <div className="col-span-5 flex items-center gap-3 min-w-0">
                        <PlayerAvatar
                          name={row.player}
                          avatarUrl={avatarMap[row.player]}
                          size={40}
                          className={`rounded-full border group-hover:border-[#39FF14]/50 transition-colors shrink-0 ${isChampion ? "border-yellow-400/70" : "border-white/10"}`}
                        />
                        <div className="min-w-0">
                          <span className="block font-bold truncate group-hover:text-[#39FF14] transition-colors">
                            {row.player}
                          </span>
                          <PlayerTagline text={taglineMap[row.player]} />
                        </div>
                        {isChampion && <Badge label={badge} finished={finished} />}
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

/**
 * The engraved title plate for the champion (or current leader). It repeats
 * the top of the table, so screen readers skip it.
 */
function TitlePlate({
  champion,
  badge,
  avatarUrl,
}: {
  champion: NonNullable<SeasonResult["champion"]>;
  badge: string;
  avatarUrl?: string;
}) {
  return (
    <div
      aria-hidden="true"
      className="relative flex items-center gap-3 md:gap-4 px-4 py-3 md:py-4 border-b border-white/10 bg-[radial-gradient(ellipse_at_15%_50%,rgba(250,204,21,0.16),transparent_60%)]"
    >
      <div
        className="rounded-full p-[2px] shrink-0"
        style={{ background: "conic-gradient(from 210deg, #FDE68A, #FACC15, #FDE68A, #FACC15, #FDE68A)", boxShadow: "0 0 18px rgba(250,204,21,0.45)" }}
      >
        <PlayerAvatar name={champion.player} avatarUrl={avatarUrl} size={48} className="rounded-full border-2 border-[#0E1117]" />
      </div>
      <div className="min-w-0 flex-1">
        <p className="text-[11px] md:text-xs font-black tracking-[0.25em] uppercase text-yellow-300/80">
          {badge === "Champion" ? "Season champion" : "Leading the season"}
        </p>
        <p className="text-lg md:text-xl font-black uppercase tracking-tight truncate">{champion.player}</p>
        <p className="text-xs text-white/60 tabular-nums">
          {champion.nights} night{champion.nights === 1 ? "" : "s"} · {champion.wins} win{champion.wins === 1 ? "" : "s"}
        </p>
      </div>
      <span className={`shrink-0 text-lg md:text-2xl font-black tabular-nums ${champion.net >= 0 ? "text-[#39FF14]" : "text-red-400"}`}>
        {formatMoney(champion.net, { signed: true })}
      </span>
    </div>
  );
}

function Badge({ label, finished }: { label: string; finished: boolean }) {
  return finished ? (
    <span className="inline-flex items-center gap-1 shrink-0 rounded-full border border-yellow-300/70 bg-[linear-gradient(135deg,rgba(253,230,138,0.3),rgba(250,204,21,0.12))] px-2 py-0.5 text-xs font-black tracking-widest uppercase text-yellow-300 shadow-[0_0_12px_rgba(250,204,21,0.35)]">
      <Trophy size={10} aria-hidden="true" />
      {label}
    </span>
  ) : (
    <span className="inline-flex items-center gap-1 shrink-0 rounded-full border border-[#39FF14]/50 bg-[#39FF14]/10 px-2 py-0.5 text-xs font-black tracking-widest uppercase text-[#39FF14] shadow-[0_0_12px_rgba(57,255,20,0.25)]">
      <Trophy size={10} aria-hidden="true" />
      {label}
    </span>
  );
}
