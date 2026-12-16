"use client";

// Client half of /rivals: the two-player picker, the face-off summary, the
// cumulative chart and the shared-game list. All numbers arrive precomputed
// from src/lib/rivalries.ts on the server.

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useTransition } from "react";
import { motion } from "framer-motion";
import { Swords, ArrowLeftRight, Zap, Users, Trophy, ChevronRight, ChevronDown } from "lucide-react";
import PlayerAvatar from "@/components/PlayerAvatar";
import RivalryChart from "@/components/LazyRivalryChart";
import ShareRivalryButton from "@/components/ShareRivalryButton";
import { RIVAL_A_COLOR, RIVAL_B_COLOR } from "@/components/rival-colors";
import { formatCurrency } from "@/lib/format";
import { rivalsHref, MIN_SHARED_GAMES_FOR_RIVAL, type HeadToHead, type RivalryPair } from "@/lib/rivalries";
import { profileSlug } from "@/lib/registered-players";

const card = "bg-white/5 backdrop-blur-xl border border-white/10 rounded-2xl";
const tileLabel = "text-xs font-bold tracking-widest uppercase text-white/40";

const reveal = (i: number) => ({
  initial: { opacity: 0, y: 12 },
  animate: { opacity: 1, y: 0 },
  transition: { duration: 0.35, delay: 0.05 * i, ease: "easeOut" as const },
});

const netClass = (n: number) => (n > 0.005 ? "text-[#39FF14]" : n < -0.005 ? "text-red-400" : "text-white/70");

function PlayerSelect({
  label,
  value,
  other,
  players,
  color,
  onChange,
}: {
  label: string;
  value: string;
  other: string;
  players: string[];
  color: string;
  onChange: (v: string) => void;
}) {
  return (
    <label className="flex-1 min-w-0">
      <span className={`${tileLabel} flex items-center gap-1.5 mb-1`}>
        <span className="w-2 h-2 rounded-full" style={{ background: color }} />
        {label}
      </span>
      <span className="relative block">
        <select
          value={value}
          onChange={(e) => onChange(e.target.value)}
          className="w-full appearance-none min-h-11 bg-black/40 border border-white/10 hover:border-[#39FF14]/40 focus:border-[#39FF14]/60 focus:outline-none rounded-xl pl-3 pr-9 text-base font-bold text-white transition-colors"
        >
          {!value && <option value="">Pick a player</option>}
          {players.map((p) => (
            <option key={p} value={p} disabled={p.toLowerCase() === other.toLowerCase()}>
              {p}
            </option>
          ))}
        </select>
        <ChevronDown size={16} className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-white/40" />
      </span>
    </label>
  );
}

function Fighter({ name, avatarUrl, net, color, align }: { name: string; avatarUrl?: string | null; net: number; color: string; align: "left" | "right" }) {
  return (
    <Link
      href={`/profile/${profileSlug(name)}`}
      className={`flex flex-col items-center gap-2 min-w-0 flex-1 group ${align === "right" ? "md:items-end" : "md:items-start"}`}
    >
      <span className="rounded-full p-0.5" style={{ boxShadow: `0 0 0 2px ${color}, 0 0 18px ${color}55` }}>
        <PlayerAvatar name={name} avatarUrl={avatarUrl} size={64} className="rounded-full" />
      </span>
      <span className="text-base md:text-xl font-black truncate max-w-full group-hover:text-[#39FF14] transition-colors">
        {name}
      </span>
      <span className={`whitespace-nowrap text-lg min-[360px]:text-xl md:text-3xl font-black tabular-nums leading-none ${netClass(net)}`}>
        {formatCurrency(net, true)}
      </span>
      <span className={tileLabel}>
        net<span className="hidden md:inline"> in shared games</span>
      </span>
    </Link>
  );
}

export default function RivalsView({
  players,
  h2h,
  pairs,
  avatarMap,
}: {
  avatarMap: Record<string, string | null | undefined>;
  players: string[];
  h2h: HeadToHead | null;
  pairs: RivalryPair[];
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const a = h2h?.a ?? "";
  const b = h2h?.b ?? "";
  const go = (na: string, nb: string) => startTransition(() => router.push(rivalsHref(na, nb)));

  const shared = h2h?.games.length ?? 0;
  const decided = (h2h?.aAhead ?? 0) + (h2h?.bAhead ?? 0);
  const aShare = decided > 0 ? (h2h!.aAhead / decided) * 100 : 50;
  const swing = h2h?.biggestSwing ?? null;
  const swingWinner = swing ? (swing.diff >= 0 ? a : b) : "";
  const recentFirst = h2h ? [...h2h.games].reverse() : [];

  return (
    <div className={`flex flex-col gap-4 transition-opacity ${pending ? "opacity-60" : ""}`}>
      {/* Header */}
      <motion.div {...reveal(0)} className="flex items-center gap-3">
        <div className="p-2.5 bg-[#39FF14]/10 rounded-xl border border-[#39FF14]/20 shrink-0">
          <Swords className="text-[#39FF14]" size={22} />
        </div>
        <div>
          <h1 className="text-2xl md:text-4xl font-black tracking-tight uppercase leading-none">Rivals</h1>
          <p className="text-white/50 text-base mt-2">Head-to-head over the games you both sat in.</p>
        </div>
      </motion.div>

      {/* Picker */}
      <motion.section {...reveal(1)} className={`${card} p-3 md:p-4`}>
        <div className="flex items-end gap-2">
          <PlayerSelect label="Player" value={a} other={b} players={players} color={RIVAL_A_COLOR} onChange={(v) => go(v, b)} />
          <button
            type="button"
            onClick={() => a && b && go(b, a)}
            disabled={!a || !b}
            aria-label="Swap players"
            className="shrink-0 w-11 h-11 inline-flex items-center justify-center rounded-xl border border-white/10 bg-black/40 text-white/60 hover:text-[#39FF14] hover:border-[#39FF14]/40 hover:shadow-[0_0_20px_rgba(57,255,20,0.25)] transition-all disabled:opacity-40"
          >
            <ArrowLeftRight size={18} />
          </button>
          <PlayerSelect label="Opponent" value={b} other={a} players={players} color={RIVAL_B_COLOR} onChange={(v) => go(a, v)} />
        </div>
      </motion.section>

      {!h2h || shared === 0 ? (
        <motion.section {...reveal(2)} className={`${card} p-8 text-center`}>
          <Users className="mx-auto text-white/20 mb-3" size={28} />
          <p className="text-sm font-bold tracking-widest uppercase text-white/40">
            {h2h ? `${a} and ${b} haven't shared a table yet` : "Pick two players to compare"}
          </p>
        </motion.section>
      ) : (
        <>
          {/* Face-off */}
          <motion.section {...reveal(2)} className={`${card} p-4 md:p-6`}>
            {shared >= MIN_SHARED_GAMES_FOR_RIVAL && (
              <div className="flex justify-end mb-2">
                <ShareRivalryButton a={a} b={b} />
              </div>
            )}
            <div className="flex items-start gap-2 md:gap-6">
              <Fighter name={a} avatarUrl={avatarMap[a]} net={h2h.aNet} color={RIVAL_A_COLOR} align="left" />
              <div className="flex flex-col items-center justify-center shrink-0 pt-4">
                <span className="text-2xl md:text-4xl font-black tabular-nums leading-none">
                  {h2h.aAhead}
                  <span className="text-white/30 mx-1">–</span>
                  {h2h.bAhead}
                </span>
                <span className={`${tileLabel} mt-1.5 text-center`}>finished ahead</span>
                {h2h.level > 0 && <span className="text-xs text-white/50 mt-1">{h2h.level} level</span>}
              </div>
              <Fighter name={b} avatarUrl={avatarMap[b]} net={h2h.bNet} color={RIVAL_B_COLOR} align="right" />
            </div>
            {/* Ahead-more-often bar: A's share of decided games. */}
            <div className="mt-5" aria-hidden>
              <div className="flex h-2 rounded-full overflow-hidden gap-0.5 bg-black/40">
                <motion.div
                  initial={{ width: "50%" }}
                  animate={{ width: `${aShare}%` }}
                  transition={{ duration: 0.8, ease: "easeOut" }}
                  className="rounded-l-full"
                  style={{ background: RIVAL_A_COLOR }}
                />
                <div className="flex-1 rounded-r-full" style={{ background: RIVAL_B_COLOR }} />
              </div>
            </div>
            <p className="text-sm text-white/60 mt-3 text-center">
              {h2h.aAhead === h2h.bAhead ? (
                <>Dead even across {shared} shared game{shared === 1 ? "" : "s"}.</>
              ) : (
                <>
                  <span className="font-bold text-white">{h2h.aAhead > h2h.bAhead ? a : b}</span> finished ahead more often,{" "}
                  {Math.max(h2h.aAhead, h2h.bAhead)} of {shared} shared game{shared === 1 ? "" : "s"}.
                </>
              )}
            </p>
          </motion.section>

          {/* Stat tiles */}
          <motion.section {...reveal(3)} className="grid grid-cols-2 md:grid-cols-3 gap-2 md:gap-3">
            <div className={`${card} p-3 md:p-4`}>
              <p className={tileLabel}>Shared games</p>
              <p className="text-2xl md:text-3xl font-black tabular-nums">{shared}</p>
            </div>
            <div className={`${card} p-3 md:p-4`}>
              <p className={tileLabel}>Gap in net</p>
              <p className="text-2xl md:text-3xl font-black tabular-nums">
                {formatCurrency(Math.abs(h2h.aNet - h2h.bNet))}
              </p>
              <p className="text-xs text-white/40 truncate">
                {Math.abs(h2h.aNet - h2h.bNet) < 0.005 ? "level" : `${h2h.aNet > h2h.bNet ? a : b} up`}
              </p>
            </div>
            {swing && (
              <Link
                href={`/games/history/${swing.id}`}
                className={`${card} p-3 md:p-4 col-span-2 md:col-span-1 group hover:border-[#39FF14]/40 hover:shadow-[0_0_20px_rgba(57,255,20,0.2)] transition-all`}
              >
                <p className={`${tileLabel} flex items-center gap-1`}>
                  <Zap size={11} className="text-yellow-400" /> Biggest swing
                </p>
                <p className="text-2xl md:text-3xl font-black tabular-nums">{formatCurrency(Math.abs(swing.diff))}</p>
                <p className="text-xs text-white/40 truncate flex items-center gap-1">
                  {swingWinner} ahead · {swing.date}
                  <ChevronRight size={12} className="text-white/30 group-hover:text-[#39FF14]" />
                </p>
              </Link>
            )}
          </motion.section>

          {/* Cumulative chart */}
          <motion.section {...reveal(4)} className={`${card} p-3 md:p-5`}>
            <div className="flex flex-wrap items-end justify-between gap-2 mb-3">
              <div>
                <h2 className="text-base md:text-lg font-black tracking-widest uppercase">Running net</h2>
                <p className="text-sm text-white/40 mt-1">Cumulative profit over shared games only.</p>
              </div>
              <div className="flex items-center gap-3 text-xs font-bold text-white/70">
                <span className="flex items-center gap-1.5">
                  <span className="w-3 h-0.5 rounded-full" style={{ background: RIVAL_A_COLOR }} />
                  {a}
                </span>
                <span className="flex items-center gap-1.5">
                  <span className="w-3 h-0.5 rounded-full" style={{ background: RIVAL_B_COLOR }} />
                  {b}
                </span>
              </div>
            </div>
            <div className="h-[240px] md:h-[340px]">
              <RivalryChart games={h2h.games} a={a} b={b} />
            </div>
          </motion.section>

          {/* Shared games */}
          <motion.section {...reveal(5)} className={`${card} p-3 md:p-5`}>
            <h2 className="text-base md:text-lg font-black tracking-widest uppercase mb-2">Shared games</h2>
            <div className="grid grid-cols-[1fr_auto_auto] gap-x-3 md:gap-x-8 px-2 pb-2 text-xs font-bold tracking-widest uppercase text-white/50">
              <span>Date</span>
              <span className="text-right truncate max-w-[5.5rem]">{a}</span>
              <span className="text-right truncate max-w-[5.5rem]">{b}</span>
            </div>
            <div className="divide-y divide-white/5">
              {recentFirst.map((g) => (
                <Link
                  key={g.id}
                  href={`/games/history/${g.id}`}
                  className="grid grid-cols-[1fr_auto_auto] gap-x-3 md:gap-x-8 items-center px-2 py-2.5 rounded-lg hover:bg-white/5 transition-colors"
                >
                  <span className="text-sm font-bold text-white/85 truncate flex items-center gap-1.5">
                    {g.diff > 0.005 && <span className="w-1.5 h-1.5 rounded-full shrink-0" style={{ background: RIVAL_A_COLOR }} />}
                    {g.diff < -0.005 && <span className="w-1.5 h-1.5 rounded-full shrink-0" style={{ background: RIVAL_B_COLOR }} />}
                    {g.date}
                  </span>
                  <span className={`text-sm font-black tabular-nums text-right min-w-[4.5rem] ${netClass(g.aNet)}`}>
                    {formatCurrency(g.aNet, true)}
                  </span>
                  <span className={`text-sm font-black tabular-nums text-right min-w-[4.5rem] ${netClass(g.bNet)}`}>
                    {formatCurrency(g.bNet, true)}
                  </span>
                </Link>
              ))}
            </div>
          </motion.section>
        </>
      )}

      {/* Suggestions */}
      {pairs.length > 0 && (
        <motion.section {...reveal(6)} className={`${card} p-3 md:p-5`}>
          <h2 className="text-sm font-black tracking-widest uppercase mb-3 flex items-center gap-2">
            <Trophy size={14} className="text-yellow-400" /> Most-played rivalries
          </h2>
          <div className="flex flex-wrap gap-2">
            {pairs.map((p) => {
              const active =
                (p.a === a && p.b === b) || (p.a === b && p.b === a);
              return (
                <Link
                  key={`${p.a}-${p.b}`}
                  href={rivalsHref(p.a, p.b)}
                  aria-current={active ? "page" : undefined}
                  className={`min-h-9 inline-flex items-center gap-1.5 text-xs font-bold tracking-wide px-3 py-1.5 rounded-md border transition-colors ${
                    active
                      ? "bg-[#39FF14]/15 border-[#39FF14]/60 text-[#39FF14]"
                      : "bg-black/30 border-white/10 text-white/70 hover:border-[#39FF14]/40 hover:text-[#39FF14]"
                  }`}
                >
                  {p.a} <span className="text-white/30">vs</span> {p.b}
                  <span className="text-white/40 tabular-nums">· {p.sharedGames}</span>
                </Link>
              );
            })}
          </div>
        </motion.section>
      )}
    </div>
  );
}
