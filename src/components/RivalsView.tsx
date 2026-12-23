"use client";

// Client half of /rivals: the two-player picker, the face-off summary, the
// cumulative chart and the shared-game list. All numbers arrive precomputed
// from src/lib/rivalries.ts on the server.
//
// Visual identity: a fight card. Each player owns a "corner" (green / cyan,
// from rival-colors.ts), the face-off is a split match poster with a VS
// medallion carrying the score, the stat tiles are the "tale of the tape" and
// the shared games read as a bout record. Every effect here is static or a
// one-time entrance — nothing loops, so no paint containment is needed.

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useTransition } from "react";
import { motion } from "framer-motion";
import { Swords, ArrowLeftRight, Zap, Users, Trophy, ChevronRight, ChevronDown, Crown, Scale, LineChart } from "lucide-react";
import PlayerAvatar from "@/components/PlayerAvatar";
import RivalryChart from "@/components/LazyRivalryChart";
import ShareRivalryButton from "@/components/ShareRivalryButton";
import { RIVAL_A_COLOR, RIVAL_B_COLOR } from "@/components/rival-colors";
import { formatCurrency } from "@/lib/format";
import { posterVersion } from "@/lib/poster-version";
import { rivalsHref, MIN_SHARED_GAMES_FOR_RIVAL, type HeadToHead, type RivalryPair } from "@/lib/rivalries";
import { profileSlug } from "@/lib/registered-players";
import { HatRoom } from "@/components/festive/Festive";

const card = "relative overflow-hidden bg-white/5 backdrop-blur-xl border border-white/10 rounded-2xl";
const tileLabel = "text-xs font-bold tracking-widest uppercase text-white/55";

const reveal = (i: number) => ({
  initial: { opacity: 0, y: 12 },
  animate: { opacity: 1, y: 0 },
  transition: { duration: 0.35, delay: 0.05 * i, ease: "easeOut" as const },
});

const netClass = (n: number) => (n > 0.005 ? "text-[#39FF14]" : n < -0.005 ? "text-red-400" : "text-white/70");

/** Hex colour + alpha (0–1) → rgba(), so corner tints follow rival-colors.ts. */
function tint(hex: string, alpha: number): string {
  const h = hex.replace("#", "");
  const r = parseInt(h.slice(0, 2), 16);
  const g = parseInt(h.slice(2, 4), 16);
  const b = parseInt(h.slice(4, 6), 16);
  return `rgba(${r},${g},${b},${alpha})`;
}

/** Thin lit strip along a card's top edge, split into the two corner colours. */
function SplitFoil() {
  return (
    <span
      aria-hidden="true"
      className="pointer-events-none absolute top-0 inset-x-6 h-px"
      style={{
        background: `linear-gradient(to right, transparent, ${tint(RIVAL_A_COLOR, 0.7)} 30%, rgba(255,255,255,0.35) 50%, ${tint(RIVAL_B_COLOR, 0.7)} 70%, transparent)`,
      }}
    />
  );
}

/** Small section heading: icon tile + uppercase title + fading rule. */
function SectionHeading({ icon, title, sub }: { icon: React.ReactNode; title: string; sub?: string }) {
  return (
    <div className="flex items-center gap-2.5 min-w-0">
      <span
        aria-hidden="true"
        className="inline-flex w-8 h-8 rounded-lg items-center justify-center shrink-0 border border-white/15"
        style={{ background: `linear-gradient(135deg, ${tint(RIVAL_A_COLOR, 0.18)}, ${tint(RIVAL_B_COLOR, 0.14)})` }}
      >
        {icon}
      </span>
      <div className="min-w-0">
        <h2 className="text-base md:text-lg font-black tracking-widest uppercase leading-none">{title}</h2>
        {sub && <p className="text-sm text-white/60 mt-1">{sub}</p>}
      </div>
    </div>
  );
}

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
      <span className={`${tileLabel} flex items-center gap-1.5 mb-1.5`}>
        <span className="w-2 h-2 rounded-full shrink-0" style={{ background: color, boxShadow: `0 0 8px ${color}` }} />
        <span className="truncate">{label}</span>
      </span>
      <span
        className="relative block rounded-xl"
        style={{ boxShadow: `inset 3px 0 0 ${color}, 0 0 16px ${tint(color, 0.08)}` }}
      >
        <select
          value={value}
          onChange={(e) => onChange(e.target.value)}
          className="w-full appearance-none min-h-12 bg-black/45 border border-white/10 hover:border-white/25 focus:border-white/40 focus:outline-none rounded-xl pl-3.5 pr-9 text-base font-black text-white transition-colors"
          style={{ backgroundImage: `linear-gradient(90deg, ${tint(color, 0.12)}, transparent 70%)` }}
        >
          {!value && <option value="">Pick a player</option>}
          {players.map((p) => (
            <option key={p} value={p} disabled={p.toLowerCase() === other.toLowerCase()}>
              {p}
            </option>
          ))}
        </select>
        <ChevronDown size={16} className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-white/55" />
      </span>
    </label>
  );
}

function Fighter({
  name,
  avatarUrl,
  net,
  color,
  corner,
  leads,
}: {
  name: string;
  avatarUrl?: string | null;
  net: number;
  color: string;
  corner: string;
  leads: boolean;
}) {
  return (
    <Link href={`/profile/${profileSlug(name)}`} className="flex flex-col items-center gap-2 min-w-0 flex-1 group text-center">
      <span className="text-xs font-black tracking-wider md:tracking-[0.2em] uppercase whitespace-nowrap" style={{ color }}>
        {corner}
      </span>
      <HatRoom className="h-2" />
      <span className="relative">
        {leads && (
          <span
            className="absolute -top-1 -right-1 z-10 inline-flex items-center justify-center w-6 h-6 rounded-full bg-[#0E1117] border border-yellow-400/60 shadow-[0_0_12px_rgba(250,204,21,0.45)]"
            title="Ahead on net"
          >
            <Crown size={13} className="text-yellow-400" aria-hidden="true" />
            <span className="sr-only">Ahead on net</span>
          </span>
        )}
        <span
          className="block rounded-full p-[3px] transition-shadow"
          style={{
            background: `conic-gradient(from 200deg, ${color}, ${tint(color, 0.25)}, ${color} 60%, ${tint(color, 0.35)}, ${color})`,
            boxShadow: `0 0 22px ${tint(color, leads ? 0.55 : 0.3)}`,
          }}
        >
          <span className="block rounded-full bg-[#0E1117] p-0.5">
            <PlayerAvatar name={name} avatarUrl={avatarUrl} size={72} className="rounded-full" />
          </span>
        </span>
      </span>
      <span className="text-base md:text-2xl font-black uppercase tracking-tight truncate max-w-full group-hover:text-[#39FF14] transition-colors">
        {name}
      </span>
      <span
        className={`whitespace-nowrap text-lg min-[360px]:text-xl md:text-3xl font-black tabular-nums leading-none px-2.5 py-1.5 rounded-lg bg-black/35 border border-white/10 ${netClass(net)}`}
      >
        {formatCurrency(net, true)}
      </span>
      <span className={tileLabel}>
        net<span className="hidden md:inline"> on shared nights</span>
      </span>
    </Link>
  );
}

/** One "tale of the tape" tile. */
function TapeTile({
  icon,
  label,
  value,
  sub,
  accent,
}: {
  icon: React.ReactNode;
  label: string;
  value: React.ReactNode;
  sub?: React.ReactNode;
  accent: string;
}) {
  return (
    <>
      <span
        aria-hidden="true"
        className="pointer-events-none absolute top-0 inset-x-4 h-px"
        style={{ background: `linear-gradient(to right, transparent, ${accent}, transparent)` }}
      />
      <p className={`${tileLabel} flex items-center gap-1.5`}>
        {icon}
        {label}
      </p>
      <p className="text-2xl md:text-3xl font-black tabular-nums mt-1.5 leading-none">{value}</p>
      {sub && <div className="text-xs text-white/60 mt-1.5 truncate">{sub}</div>}
    </>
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
  const netGap = h2h ? h2h.aNet - h2h.bNet : 0;
  const aLeads = netGap > 0.005;
  const bLeads = netGap < -0.005;

  return (
    <div className={`flex flex-col gap-4 md:gap-5 transition-opacity ${pending ? "opacity-60" : ""}`}>
      {/* Header: crossed-swords badge + split-colour title. */}
      <motion.div {...reveal(0)} className="flex items-center gap-3.5">
        <div
          className="relative shrink-0 w-12 h-12 md:w-14 md:h-14 rounded-2xl border border-white/20 flex items-center justify-center"
          style={{
            background: `linear-gradient(135deg, ${tint(RIVAL_A_COLOR, 0.22)}, rgba(255,255,255,0.03) 50%, ${tint(RIVAL_B_COLOR, 0.22)})`,
            boxShadow: `-6px 0 20px ${tint(RIVAL_A_COLOR, 0.15)}, 6px 0 20px ${tint(RIVAL_B_COLOR, 0.15)}`,
          }}
        >
          <Swords className="text-white" size={24} />
        </div>
        <div className="min-w-0">
          <p className="text-xs font-black tracking-[0.2em] uppercase text-white/55">Head to head</p>
          <h1
            className="text-3xl md:text-4xl font-black tracking-tight uppercase leading-none bg-clip-text text-transparent mt-1"
            style={{ backgroundImage: `linear-gradient(90deg, ${RIVAL_A_COLOR}, #ffffff 50%, ${RIVAL_B_COLOR})` }}
          >
            Rivals
          </h1>
          <p className="text-white/60 text-sm md:text-base mt-1.5">Head-to-head over the nights you both played.</p>
        </div>
      </motion.div>

      {/* Picker: two corners with the swap medallion between them. */}
      <motion.section {...reveal(1)} className={`${card} p-3 md:p-4`}>
        <SplitFoil />
        <div className="flex items-end gap-2 md:gap-3">
          <PlayerSelect label="Player" value={a} other={b} players={players} color={RIVAL_A_COLOR} onChange={(v) => go(v, b)} />
          <button
            type="button"
            onClick={() => a && b && go(b, a)}
            disabled={!a || !b}
            aria-label="Swap players"
            className="shrink-0 w-12 h-12 inline-flex items-center justify-center rounded-full border border-white/20 bg-[#0E1117] text-white/70 hover:text-white hover:border-white/50 hover:shadow-[0_0_20px_rgba(57,255,20,0.4)] transition-[color,border-color,box-shadow] disabled:opacity-40"
            style={{ backgroundImage: `linear-gradient(135deg, ${tint(RIVAL_A_COLOR, 0.18)}, transparent 50%, ${tint(RIVAL_B_COLOR, 0.18)})` }}
          >
            <ArrowLeftRight size={18} />
          </button>
          <PlayerSelect label="Opponent" value={b} other={a} players={players} color={RIVAL_B_COLOR} onChange={(v) => go(a, v)} />
        </div>
      </motion.section>

      {!h2h || shared === 0 ? (
        <motion.section {...reveal(2)} className={`${card} px-6 py-10 text-center`}>
          <SplitFoil />
          {/* Unfilled fight poster: two empty corners either side of a dim VS. */}
          <div aria-hidden="true" className="flex items-center justify-center gap-4 mb-5">
            <span
              className="w-14 h-14 rounded-full border-2 border-dashed flex items-center justify-center text-xl font-black"
              style={{ borderColor: tint(RIVAL_A_COLOR, 0.4), color: tint(RIVAL_A_COLOR, 0.6) }}
            >
              ?
            </span>
            <span className="text-lg font-black italic tracking-widest text-white/25">VS</span>
            <span
              className="w-14 h-14 rounded-full border-2 border-dashed flex items-center justify-center text-xl font-black"
              style={{ borderColor: tint(RIVAL_B_COLOR, 0.4), color: tint(RIVAL_B_COLOR, 0.6) }}
            >
              ?
            </span>
          </div>
          <Users className="mx-auto text-white/20 mb-2" size={22} />
          <p className="text-sm font-bold tracking-widest uppercase text-white/60">
            {h2h ? `${a} and ${b} haven't shared a table yet` : "Pick two players to compare"}
          </p>
          {h2h && <p className="text-sm text-white/50 mt-2">The bout&apos;s still to be booked.</p>}
        </motion.section>
      ) : (
        <>
          {/* Face-off: split match poster. */}
          <motion.section
            {...reveal(2)}
            className="relative overflow-hidden rounded-2xl border border-white/15 backdrop-blur-xl p-4 md:p-6"
            style={{
              background: `linear-gradient(115deg, ${tint(RIVAL_A_COLOR, 0.13)} 0%, rgba(255,255,255,0.03) 46%, rgba(255,255,255,0.03) 54%, ${tint(RIVAL_B_COLOR, 0.13)} 100%)`,
              boxShadow: `-10px 0 40px ${tint(RIVAL_A_COLOR, 0.06)}, 10px 0 40px ${tint(RIVAL_B_COLOR, 0.06)}`,
            }}
          >
            <SplitFoil />
            {/* Diagonal seam down the middle of the poster. */}
            <span
              aria-hidden="true"
              className="pointer-events-none absolute inset-y-0 left-1/2 w-px -translate-x-1/2 rotate-[8deg] scale-y-125 bg-gradient-to-b from-transparent via-white/15 to-transparent"
            />
            <div className="relative flex items-center justify-between gap-2 mb-3 min-h-9">
              <span className="text-xs font-black tracking-[0.16em] uppercase text-white/55">
                {shared} round{shared === 1 ? "" : "s"} on the card
              </span>
              {shared >= MIN_SHARED_GAMES_FOR_RIVAL && (
                <ShareRivalryButton a={a} b={b} version={posterVersion(JSON.stringify(h2h))} />
              )}
            </div>
            <div className="relative flex items-start gap-1.5 md:gap-6">
              <Fighter name={a} avatarUrl={avatarMap[a]} net={h2h.aNet} color={RIVAL_A_COLOR} corner="Green corner" leads={aLeads} />
              {/* VS medallion carrying the games-ahead score. */}
              <div className="flex flex-col items-center shrink-0 pt-7 md:pt-8">
                <div
                  className="w-[5.5rem] h-[5.5rem] md:w-28 md:h-28 rounded-full p-[2px]"
                  style={{
                    background: `conic-gradient(from 180deg, ${RIVAL_B_COLOR}, ${RIVAL_A_COLOR}, ${RIVAL_B_COLOR})`,
                    boxShadow: `-6px 0 18px ${tint(RIVAL_A_COLOR, 0.3)}, 6px 0 18px ${tint(RIVAL_B_COLOR, 0.3)}`,
                  }}
                >
                  <div className="w-full h-full rounded-full bg-[#0E1117] flex flex-col items-center justify-center">
                    <span className="text-xs md:text-sm font-black italic tracking-widest text-white/60 leading-none">VS</span>
                    <span className="text-xl md:text-3xl font-black tabular-nums leading-none mt-1 whitespace-nowrap">
                      <span style={{ color: RIVAL_A_COLOR }}>{h2h.aAhead}</span>
                      <span className="text-white/50 mx-0.5 md:mx-1">–</span>
                      <span style={{ color: RIVAL_B_COLOR }}>{h2h.bAhead}</span>
                    </span>
                  </div>
                </div>
                <span className={`${tileLabel} mt-2 text-center text-xs`}>finished ahead</span>
                {h2h.level > 0 && (
                  <span className="text-xs text-white/65 mt-1 px-2 py-0.5 rounded-full border border-white/10 bg-black/30">
                    {h2h.level} level
                  </span>
                )}
              </div>
              <Fighter name={b} avatarUrl={avatarMap[b]} net={h2h.bNet} color={RIVAL_B_COLOR} corner="Cyan corner" leads={bLeads} />
            </div>
            {/* Ahead-more-often bar: A's share of decided games, as a tug-of-war rope. */}
            <div className="relative mt-6" aria-hidden>
              <div className="relative flex h-3 rounded-full overflow-hidden gap-0.5 bg-black/50 border border-white/10">
                <motion.div
                  initial={{ width: "50%" }}
                  animate={{ width: `${aShare}%` }}
                  transition={{ duration: 0.8, ease: "easeOut" }}
                  className="rounded-l-full"
                  style={{ background: `linear-gradient(90deg, ${tint(RIVAL_A_COLOR, 0.5)}, ${RIVAL_A_COLOR})`, boxShadow: `0 0 12px ${tint(RIVAL_A_COLOR, 0.5)}` }}
                />
                <div
                  className="flex-1 rounded-r-full"
                  style={{ background: `linear-gradient(90deg, ${RIVAL_B_COLOR}, ${tint(RIVAL_B_COLOR, 0.5)})`, boxShadow: `0 0 12px ${tint(RIVAL_B_COLOR, 0.5)}` }}
                />
              </div>
              {/* Centre notch: the halfway mark. */}
              <span className="absolute left-1/2 -top-1 -bottom-1 w-0.5 -translate-x-1/2 rounded-full bg-white/70" />
            </div>
            <p className="relative text-sm text-white/60 mt-3 text-center">
              {h2h.aAhead === h2h.bAhead ? (
                <>Dead even across {shared} shared night{shared === 1 ? "" : "s"}.</>
              ) : (
                <>
                  <span className="font-bold text-white">{h2h.aAhead > h2h.bAhead ? a : b}</span> finished ahead more often,{" "}
                  {Math.max(h2h.aAhead, h2h.bAhead)} of {shared} shared night{shared === 1 ? "" : "s"}.
                </>
              )}
            </p>
          </motion.section>

          {/* Tale of the tape */}
          <motion.section {...reveal(3)}>
            <p className={`${tileLabel} mb-2 flex items-center gap-2`}>
              Tale of the tape
              <span aria-hidden="true" className="flex-1 h-px bg-gradient-to-r from-white/15 to-transparent" />
            </p>
            <div className="grid grid-cols-2 md:grid-cols-3 gap-2 md:gap-3">
              <div className={`${card} p-3 md:p-4`}>
                <TapeTile
                  icon={<Swords size={11} className="text-white/60" />}
                  label="Shared nights"
                  value={shared}
                  sub={`${decided} decided`}
                  accent="rgba(255,255,255,0.35)"
                />
              </div>
              <div className={`${card} p-3 md:p-4`}>
                <TapeTile
                  icon={<Scale size={11} className="text-cyan-300" />}
                  label="Gap in net"
                  value={formatCurrency(Math.abs(h2h.aNet - h2h.bNet))}
                  sub={
                    <span className="flex items-center gap-1.5 min-w-0">
                      {!(Math.abs(h2h.aNet - h2h.bNet) < 0.005) && (
                        <span className="w-1.5 h-1.5 rounded-full shrink-0" style={{ background: h2h.aNet > h2h.bNet ? RIVAL_A_COLOR : RIVAL_B_COLOR }} />
                      )}
                      <span className="truncate">
                        {Math.abs(h2h.aNet - h2h.bNet) < 0.005 ? "level" : `${h2h.aNet > h2h.bNet ? a : b} up`}
                      </span>
                    </span>
                  }
                  accent="rgba(103,232,249,0.6)"
                />
              </div>
              {swing && (
                <Link
                  href={`/games/history/${swing.id}`}
                  className={`${card} p-3 md:p-4 col-span-2 md:col-span-1 group hover:border-[#39FF14]/40 hover:shadow-[0_0_20px_rgba(57,255,20,0.4)] transition-[border-color,box-shadow]`}
                >
                  <TapeTile
                    icon={<Zap size={11} className="text-yellow-400" />}
                    label="Biggest swing"
                    value={formatCurrency(Math.abs(swing.diff))}
                    sub={
                      <span className="flex items-center gap-1 min-w-0">
                        <span className="w-1.5 h-1.5 rounded-full shrink-0" style={{ background: swing.diff >= 0 ? RIVAL_A_COLOR : RIVAL_B_COLOR }} />
                        <span className="truncate">
                          {swingWinner} ahead · {swing.date}
                        </span>
                        <ChevronRight size={12} className="shrink-0 text-white/50 group-hover:text-[#39FF14]" />
                      </span>
                    }
                    accent="rgba(250,204,21,0.6)"
                  />
                </Link>
              )}
            </div>
          </motion.section>

          {/* Cumulative chart */}
          <motion.section {...reveal(4)} className={`${card} p-3 md:p-5`}>
            <SplitFoil />
            <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
              <SectionHeading
                icon={<LineChart size={15} className="text-white/80" />}
                title="Running net"
                sub="Cumulative profit over shared nights only."
              />
              <div className="flex flex-wrap items-center gap-2 text-xs font-bold text-white/80">
                {[
                  { name: a, color: RIVAL_A_COLOR },
                  { name: b, color: RIVAL_B_COLOR },
                ].map((s) => (
                  <span
                    key={s.color}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border bg-black/30 max-w-[10rem]"
                    style={{ borderColor: tint(s.color, 0.35) }}
                  >
                    <span className="w-3 h-0.5 rounded-full shrink-0" style={{ background: s.color, boxShadow: `0 0 6px ${s.color}` }} />
                    <span className="truncate">{s.name}</span>
                  </span>
                ))}
              </div>
            </div>
            <div className="h-[240px] md:h-[340px] rounded-xl bg-black/20 border border-white/5 pt-2 pr-1">
              <RivalryChart games={h2h.games} a={a} b={b} />
            </div>
          </motion.section>

          {/* Shared games: the bout record. */}
          <motion.section {...reveal(5)} className={`${card} p-3 md:p-5`}>
            <SplitFoil />
            <div className="mb-3">
              <SectionHeading icon={<Trophy size={15} className="text-white/80" />} title="Shared nights" sub="Every round, newest first." />
            </div>
            <div className="grid grid-cols-[1fr_auto_auto] gap-x-2 md:gap-x-6 px-2 pb-2 text-xs font-bold tracking-widest uppercase text-white/60">
              <span>Date</span>
              <span className="text-right truncate max-w-[5.5rem] min-w-[4.5rem]" style={{ color: tint(RIVAL_A_COLOR, 0.8) }}>
                {a}
              </span>
              <span className="text-right truncate max-w-[5.5rem] min-w-[4.5rem]" style={{ color: tint(RIVAL_B_COLOR, 0.8) }}>
                {b}
              </span>
            </div>
            <div className="flex flex-col gap-1.5">
              {recentFirst.map((g, i) => {
                const winner = g.diff > 0.005 ? RIVAL_A_COLOR : g.diff < -0.005 ? RIVAL_B_COLOR : null;
                return (
                  <Link
                    key={g.id}
                    href={`/games/history/${g.id}`}
                    className="relative overflow-hidden grid grid-cols-[1fr_auto_auto] gap-x-2 md:gap-x-6 items-center pl-3 pr-2 py-2.5 rounded-xl bg-black/25 border border-white/5 hover:border-white/20 hover:bg-white/5 transition-colors"
                    style={winner ? { boxShadow: `inset 3px 0 0 ${winner}` } : undefined}
                  >
                    <span className="flex items-center gap-2 min-w-0">
                      <span className="shrink-0 text-xs font-black tabular-nums tracking-wide text-white/50 w-7 max-[374px]:hidden">
                        R{shared - i}
                      </span>
                      <span className="text-sm max-[374px]:text-xs font-bold text-white/85 truncate">{g.date}</span>
                    </span>
                    <span
                      className={`text-sm font-black tabular-nums text-right min-w-[4.5rem] px-1.5 py-0.5 rounded-md ${netClass(g.aNet)}`}
                      style={g.diff > 0.005 ? { background: tint(RIVAL_A_COLOR, 0.1) } : undefined}
                    >
                      {formatCurrency(g.aNet, true)}
                    </span>
                    <span
                      className={`text-sm font-black tabular-nums text-right min-w-[4.5rem] px-1.5 py-0.5 rounded-md ${netClass(g.bNet)}`}
                      style={g.diff < -0.005 ? { background: tint(RIVAL_B_COLOR, 0.12) } : undefined}
                    >
                      {formatCurrency(g.bNet, true)}
                    </span>
                  </Link>
                );
              })}
            </div>
          </motion.section>
        </>
      )}

      {/* Suggestions: a strip of fight tickets. */}
      {pairs.length > 0 && (
        <motion.section {...reveal(6)} className={`${card} p-3 md:p-5`}>
          <SplitFoil />
          <div className="mb-3">
            <SectionHeading icon={<Trophy size={15} className="text-yellow-400" />} title="Most-played rivalries" />
          </div>
          <div className="flex flex-wrap gap-2">
            {pairs.map((p) => {
              const active =
                (p.a === a && p.b === b) || (p.a === b && p.b === a);
              return (
                <Link
                  key={`${p.a}-${p.b}`}
                  href={rivalsHref(p.a, p.b)}
                  aria-current={active ? "page" : undefined}
                  className={`min-h-10 inline-flex items-stretch overflow-hidden text-xs font-bold tracking-wide rounded-lg border transition-[border-color,box-shadow,color] ${
                    active
                      ? "bg-[#39FF14]/10 border-[#39FF14]/60 text-white shadow-[0_0_16px_rgba(57,255,20,0.25)]"
                      : "bg-black/30 border-white/10 text-white/75 hover:border-[#39FF14]/40 hover:text-white hover:shadow-[0_0_20px_rgba(57,255,20,0.4)]"
                  }`}
                >
                  <span className="inline-flex items-center gap-1.5 px-3 py-1.5">
                    <span className="w-1.5 h-1.5 rounded-full shrink-0" style={{ background: RIVAL_A_COLOR }} aria-hidden="true" />
                    {p.a}
                    <span className="text-xs font-black italic text-white/50 mx-0.5">VS</span>
                    {p.b}
                    <span className="w-1.5 h-1.5 rounded-full shrink-0" style={{ background: RIVAL_B_COLOR }} aria-hidden="true" />
                  </span>
                  {/* Ticket stub: shared-game count behind a perforated edge. */}
                  <span
                    className={`inline-flex items-center px-2.5 tabular-nums border-l border-dashed ${
                      active ? "border-[#39FF14]/40 text-[#39FF14]" : "border-white/15 text-white/60"
                    }`}
                  >
                    {p.sharedGames}
                    <span className="sr-only"> shared nights</span>
                  </span>
                </Link>
              );
            })}
          </div>
        </motion.section>
      )}
    </div>
  );
}
