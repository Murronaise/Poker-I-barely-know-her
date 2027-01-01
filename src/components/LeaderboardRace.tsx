"use client";

import Link from "@/lib/groups/nav";
import { motion, useReducedMotion } from "framer-motion";
import { ArrowDownRight, ArrowUpRight, Crown, Flag } from "@/components/icons";
import PlayerAvatar from "@/components/PlayerAvatar";
import PlayerTagline from "@/components/PlayerTagline";
import CountUpNumber from "@/components/CountUpNumber";
import RankMedal, { medalFor } from "@/components/RankMedal";
import type { LeaderboardRow } from "@/lib/leaderboard-data";
import { isNegativeFormatted } from "@/lib/money";
import { useFestive } from "@/lib/use-festive";
import { useIsMounted } from "@/lib/use-hydration";
import { SnowCap } from "@/components/festive/Festive";

/** "−£10.00" → -10, "75%" → 75, "3 nights" → 3. */
function amount(value: string): number {
  const size = Number(value.replace(/[^0-9.]/g, "")) || 0;
  return isNegativeFormatted(value) ? -size : size;
}

/** A finish-line checker, drawn with CSS so it costs nothing. */
const CHECKER =
  "repeating-conic-gradient(rgba(255,255,255,0.5) 0 25%, rgba(255,255,255,0.05) 0 50%) 0 0 / 4px 4px";

/**
 * A board drawn as a race: each player's photo sits where their number falls
 * on a shared scale that always includes zero, so the gaps between players
 * show as well as the order. Rows arrive ranked.
 *
 * Above the race, the top three stand on a podium. It repeats what the first
 * rows already say, so it's hidden from screen readers.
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
  // The board a page opens on is drawn in place, or the server would send it
  // hidden until the code arrived. Boards opened after that make their entrance.
  const mounted = useIsMounted();
  const still = reduceMotion || !mounted;
  const values = rows.map((r) => amount(r.value));
  const low = Math.min(0, ...values);
  const span = Math.max(0, ...values) - low || 1;
  const zero = ((0 - low) / span) * 100;

  return (
    <section className="relative shrink-0 mb-4 rounded-2xl border border-white/10 bg-white/5 backdrop-blur-xl overflow-hidden shadow-[0_10px_40px_rgba(0,0,0,0.35)]">
      {/* Foil edge: gold into neon green */}
      <span
        aria-hidden="true"
        className="pointer-events-none absolute top-0 inset-x-6 h-px"
        style={{ background: "linear-gradient(to right, transparent, rgba(232,201,143,0.75) 30%, rgba(255,255,255,0.4) 50%, rgba(57,255,20,0.7) 70%, transparent)" }}
      />

      <Podium rows={rows} avatarMap={avatarMap} still={still} />

      {/* Lane header */}
      <div
        aria-hidden="true"
        className="flex items-center gap-2 md:gap-4 px-3 md:px-4 py-2 border-y border-white/10 bg-black/30 text-sm font-black text-white/70"
      >
        <span className="w-[68px] min-[360px]:w-[80px] md:w-48 shrink-0">The field</span>
        <span className="flex-1 min-w-0 flex items-center justify-end gap-1 mx-[17px]">
          <Flag size={11} className="text-white/55" />
          <span className="hidden min-[400px]:inline">Finish</span>
        </span>
        <span className="min-w-[64px] min-[360px]:min-w-[70px] md:min-w-28 shrink-0 text-right whitespace-nowrap text-[#7DFF62]/70">{metricLabel}</span>
      </div>

      <ol aria-label={`${metricLabel} standings`} className="divide-y divide-white/5">
        {rows.map((row, i) => {
          const v = values[i];
          const at = ((v - low) / span) * 100;
          const negative = v < 0;
          const leader = row.rank === 1;
          const medal = medalFor(row.rank);
          const tone = negative ? "#FF6F61" : "#7DFF62";
          const trend = row.trendDirection === "up" ? "trending up" : row.trendDirection === "down" ? "trending down" : "";
          const delay = i * 0.06;
          return (
            <li key={row.player} className="relative">
              {medal && (
                <span
                  aria-hidden="true"
                  className="pointer-events-none absolute left-0 inset-y-0 w-[3px]"
                  style={{ background: `linear-gradient(to bottom, transparent, ${medal.fill}, transparent)`, boxShadow: `0 0 10px ${medal.glow}` }}
                />
              )}
              <Link
                href={`/profile/${encodeURIComponent(row.player.toLowerCase().replace(/ /g, "-"))}`}
                aria-label={`Rank ${row.rank}: ${row.player}, ${metricLabel} ${row.value}, win rate ${row.winRate}, ${row.sessions} ${row.sessions === 1 ? "night" : "nights"}${trend ? `, ${trend}` : ""}`}
                className={`group flex items-center gap-2 md:gap-4 px-3 md:px-4 min-h-[62px] py-1.5 transition-colors hover:bg-white/[0.06] focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#7DFF62]/60 ${
                  leader ? "bg-[linear-gradient(90deg,rgba(232,201,143,0.10),rgba(232,201,143,0.02)_60%,transparent)]" : ""
                }`}
              >
                <div className="w-[76px] min-[360px]:w-[84px] md:w-48 shrink-0">
                  <p className={`flex items-center gap-1 md:gap-1.5 text-[13px] md:text-base font-black ${leader ? "text-yellow-300" : "text-white"}`}>
                    <span className="hidden md:inline-flex"><RankMedal rank={row.rank} size={22} /></span>
                    <span className="md:hidden inline-flex"><RankMedal rank={row.rank} size={20} /></span>
                    <span className="truncate group-hover:text-[#7DFF62] transition-colors">{row.player}</span>
                    {leader && <Crown size={12} aria-hidden="true" className="hidden md:block shrink-0 text-yellow-400 fill-yellow-400 drop-shadow-[0_0_6px_rgba(232,201,143,0.7)]" />}
                  </p>
                  <PlayerTagline text={taglineMap[row.player]} />
                  <p className="flex items-center gap-1 text-xs font-semibold text-white/55 tabular-nums whitespace-nowrap mt-0.5">
                    <span className="hidden md:inline">{row.winRate} win · </span>
                    {row.sessions} {row.sessions === 1 ? "night" : "nights"}
                    {row.trendDirection === "up" && (
                      <span className="inline-flex items-center justify-center w-3.5 h-3.5 rounded-sm bg-[#7DFF62]/15">
                        <ArrowUpRight size={11} aria-hidden="true" className="text-[#7DFF62]" />
                      </span>
                    )}
                    {row.trendDirection === "down" && (
                      <span className="inline-flex items-center justify-center w-3.5 h-3.5 rounded-sm bg-red-400/15">
                        <ArrowDownRight size={11} aria-hidden="true" className="text-red-400" />
                      </span>
                    )}
                  </p>
                </div>

                {/* The track is inset by half a photo so both ends stay inside it. */}
                <div aria-hidden="true" className="relative flex-1 self-stretch min-w-0 mx-[17px]">
                  {/* The lane itself, with quarter marks and a chequered finish */}
                  <span className="absolute -inset-x-[17px] top-1/2 -mt-[11px] h-[22px] rounded-full bg-black/30 border border-white/[0.06] shadow-[inset_0_1px_3px_rgba(0,0,0,0.5)]" />
                  {[25, 50, 75].map((q) => (
                    <span key={q} className="absolute top-1/2 -mt-[5px] h-[10px] w-px bg-white/10" style={{ left: `${q}%` }} />
                  ))}
                  <span className="absolute top-1/2 -mt-[11px] h-[22px] w-[5px] -right-[17px] rounded-r-full opacity-60" style={{ background: CHECKER }} />
                  <span className="absolute -inset-y-1.5 w-px bg-white/25" style={{ left: `${zero}%` }} />
                  <motion.span
                    initial={still ? false : { scaleX: 0 }}
                    animate={{ scaleX: 1 }}
                    transition={{ duration: 0.6, delay, ease: "easeOut" }}
                    className="absolute top-1/2 -mt-0.5 h-1 rounded-full"
                    style={{
                      left: `${Math.min(zero, at)}%`,
                      width: `${Math.abs(at - zero)}%`,
                      originX: negative ? 1 : 0,
                      background: `linear-gradient(${negative ? 270 : 90}deg, transparent, ${tone})`,
                      boxShadow: `0 0 8px ${negative ? "rgba(248,113,113,0.45)" : "rgba(57,255,20,0.45)"}`,
                    }}
                  />
                  <motion.span
                    initial={still ? false : { left: `${zero}%` }}
                    animate={{ left: `${at}%` }}
                    transition={{ duration: 0.6, delay, ease: "easeOut" }}
                    className="absolute top-1/2 -mt-[17px] -ml-[17px] h-[34px] w-[34px]"
                  >
                    {medal ? (
                      <span
                        className="block h-[34px] w-[34px] rounded-full transition-transform group-hover:scale-110"
                        style={{ border: `2px solid ${medal.fill}`, boxShadow: `0 0 14px ${medal.glow}` }}
                      >
                        <PlayerAvatar name={row.player} avatarUrl={avatarMap[row.player]} size={30} className="rounded-full" />
                      </span>
                    ) : (
                      <PlayerAvatar
                        name={row.player}
                        avatarUrl={avatarMap[row.player]}
                        size={34}
                        className={`rounded-full border-2 transition-transform group-hover:scale-110 ${
                          negative ? "border-red-400 shadow-[0_0_10px_rgba(248,113,113,0.35)]" : "border-[#7DFF62] shadow-[0_0_10px_rgba(57,255,20,0.3)]"
                        }`}
                      />
                    )}
                  </motion.span>
                </div>

                <span
                  className={`w-[64px] min-[360px]:w-[70px] md:w-28 shrink-0 text-right text-[13px] md:text-lg font-black tabular-nums whitespace-nowrap ${negative ? "text-red-400" : "text-[#7DFF62]"}`}
                  style={{ textShadow: `0 0 12px ${negative ? "rgba(248,113,113,0.35)" : "rgba(57,255,20,0.35)"}` }}
                >
                  <CountUpNumber text={row.value} />
                </span>
              </Link>
            </li>
          );
        })}
      </ol>
    </section>
  );
}

/** Podium step heights by finishing slot (1st, 2nd, 3rd), phone / desktop. */
const STEP = [
  "h-[58px] md:h-[72px]",
  "h-[42px] md:h-[52px]",
  "h-[30px] md:h-[38px]",
];

function Podium({
  rows,
  avatarMap,
  still,
}: {
  rows: LeaderboardRow[];
  avatarMap: Record<string, string | null | undefined>;
  /** Draw it in place, with no entrance. */
  still: boolean;
}) {
  const festive = useFestive();
  const top = rows.slice(0, 3);
  if (top.length === 0) return null;
  // Classic podium order: 2nd, 1st, 3rd. Missing places leave an empty spot.
  const slots = [1, 0, 2];

  return (
    <div
      aria-hidden="true"
      className="relative px-3 md:px-6 pt-5 md:pt-6 bg-[radial-gradient(ellipse_at_50%_100%,rgba(232,201,143,0.12),transparent_65%)]"
    >
      <div className="grid grid-cols-3 items-end gap-2 md:gap-4 max-w-md mx-auto">
        {slots.map((slot) => {
          const row = top[slot];
          if (!row) return <div key={slot} />;
          const medal = medalFor(row.rank) ?? medalFor(slot + 1)!;
          const first = slot === 0;
          const negative = isNegativeFormatted(row.value);
          const avatar = first ? 60 : 46;
          return (
            <div key={row.player} className="flex flex-col items-center min-w-0">
              <motion.div
                initial={still ? false : { opacity: 0, y: 14 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.45, delay: 0.25 + (2 - slot) * 0.1, ease: "easeOut" }}
                className="flex flex-col items-center min-w-0 w-full"
              >
                {/* In December the leader wears a gold Santa hat, in the crown's place. */}
                {first && <Crown size={18} className={`text-yellow-400 fill-yellow-400 mb-1 drop-shadow-[0_0_8px_rgba(232,201,143,0.8)] ${festive ? "invisible" : ""}`} />}
                <div
                  className="rounded-full p-[2px]"
                  style={{ background: `conic-gradient(from 210deg, ${medal.rim}, ${medal.fill}, ${medal.rim}, ${medal.fill}, ${medal.rim})`, boxShadow: `0 0 18px ${medal.glow}` }}
                >
                  <PlayerAvatar name={row.player} avatarUrl={avatarMap[row.player]} size={avatar} className="rounded-full border-2 border-[#070909]" festiveHat={first ? "gold" : "red"} />
                </div>
                <p className={`mt-1.5 w-full text-center truncate font-black ${first ? "text-sm md:text-base text-white" : "text-xs md:text-sm text-white/80"}`}>
                  {row.player}
                </p>
                <p className={`text-xs md:text-sm font-black tabular-nums mb-1.5 ${negative ? "text-red-400" : "text-[#7DFF62]"}`}>
                  {row.value}
                </p>
              </motion.div>
              <motion.div
                initial={still ? false : { scaleY: 0 }}
                animate={{ scaleY: 1 }}
                transition={{ duration: 0.5, delay: 0.1 + (2 - slot) * 0.1, ease: [0.22, 1, 0.36, 1] }}
                style={{
                  originY: 1,
                  background: `linear-gradient(180deg, ${medal.fill}38, ${medal.fill}0d 70%, transparent)`,
                  borderColor: `${medal.fill}66`,
                  boxShadow: `inset 0 1px 0 ${medal.rim}99`,
                }}
                className={`relative w-full ${STEP[slot]} rounded-t-lg border border-b-0 flex items-start justify-center pt-1.5`}
              >
                <SnowCap kind="step" />
                <span
                  className="text-lg md:text-2xl font-black tabular-nums leading-none"
                  style={{ color: medal.fill, textShadow: `0 0 12px ${medal.glow}` }}
                >
                  {row.rank}
                </span>
              </motion.div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
