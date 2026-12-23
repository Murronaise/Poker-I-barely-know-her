"use client";

// The boards on the Leaderboards page. All fifteen arrive together, so changing
// board never waits for the server: pick one from the strip, swipe the board
// sideways, or use the two buttons under it. Seasons still come from the server.
// The address keeps up, so a board can be shared or reloaded, but Back leaves
// the page rather than going through everything you looked at.

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useOptimistic, useRef, useState, useTransition, type ReactNode } from "react";
import { motion, useReducedMotion, type PanInfo } from "framer-motion";
import { ChevronLeft, ChevronRight, Trophy } from "lucide-react";
import EdgeFadeRow from "@/components/EdgeFadeRow";
import LeaderboardRace from "@/components/LeaderboardRace";
import Picture from "@/components/Picture";
import { AWARDS, type AwardSlug } from "@/lib/award-list";
import { picture } from "@/lib/pictures";
import type { LeaderboardCategory } from "@/lib/leaderboard-data";

/** The board you land on. */
export const RICH_LIST = "overall-leader";

type SeasonPill = { id: string | null; label: string; kind: "all" | "year" | "quarter" };

const STRIP = "flex gap-1.5 overflow-x-auto overscroll-x-contain [scrollbar-width:none] [&::-webkit-scrollbar]:hidden";
const hrefFor = (slug: string, season: string | null) => `/leaderboards?category=${slug}${season ? `&season=${season}` : ""}`;

export default function Boards({
  boards,
  season,
  seasons,
  avatarMap,
  taglineMap,
  standings,
  profits,
}: {
  /** Every board, in the strip's order. */
  boards: LeaderboardCategory[];
  season: { id: string; label: string } | null;
  seasons: SeasonPill[];
  avatarMap: Record<string, string | null | undefined>;
  taglineMap: Record<string, string | null | undefined>;
  /** The season's table, which only goes with the profit board. */
  standings: ReactNode;
  /** The chips chart, which only goes with the profit board. */
  profits: ReactNode;
}) {
  const router = useRouter();
  const reduceMotion = useReducedMotion();
  const asked = useSearchParams().get("category") ?? RICH_LIST;
  const at = Math.max(0, boards.findIndex((b) => b.slug === asked));
  const board = boards[at];
  const award = AWARDS[board.slug as AwardSlug];
  const isRichList = board.slug === RICH_LIST;

  // Which side the next board comes in from: 1 from the right, -1 from the left, 0 on arrival.
  const [from, setFrom] = useState(0);
  const [waiting, startWaiting] = useTransition();
  const [seasonShown, showSeason] = useOptimistic(season?.id ?? null);
  const top = useRef<HTMLDivElement>(null);
  const swiped = useRef(false);

  const pick = (i: number) => {
    if (i === at || !boards[i]) return;
    setFrom(i > at ? 1 : -1);
    window.history.replaceState(null, "", hrefFor(boards[i].slug, season?.id ?? null));
    // Down the page with the strip pinned to the top? Start the new board from its top.
    const y = top.current!.getBoundingClientRect().top;
    if (y < 60 && window.matchMedia("(max-width: 767px)").matches) window.scrollBy({ top: y - 60, behavior: "instant" });
  };

  // Have the pictures either side ready, so a swipe never shows an empty plaque.
  useEffect(() => {
    for (const b of [boards[at - 1], boards[at + 1]]) if (b) new Image().src = picture(AWARDS[b.slug as AwardSlug].picture).src;
  }, [at, boards]);

  const letGo = (_: unknown, { offset, velocity }: PanInfo) => {
    setTimeout(() => (swiped.current = false), 0);
    if (Math.abs(offset.x) > 70 || Math.abs(velocity.x) > 450) pick(at + (offset.x < 0 ? 1 : -1));
  };

  return (
    <>
      {/* Each board is an engraved name plate with its shelf number. On phones the strip stays at the top as you scroll. */}
      <div ref={top} />
      <nav
        aria-label="Leaderboard categories"
        className="sticky top-[60px] md:top-0 md:static -mx-4 md:mx-0 px-4 md:px-0 py-2 md:py-0 mb-1 md:mb-3 shrink-0 min-w-0 z-30 bg-[#0E1117]/85 md:bg-transparent backdrop-blur-md md:backdrop-blur-0 border-b border-white/5 md:border-0"
      >
        <EdgeFadeRow current={board.slug} className={`${STRIP} md:flex-wrap md:overflow-visible`}>
          {boards.map((b, i) => {
            const active = i === at;
            return (
              <Link
                key={b.slug}
                href={hrefFor(b.slug, season?.id ?? null)}
                prefetch={false}
                onNavigate={(e) => {
                  e.preventDefault();
                  pick(i);
                }}
                aria-current={active ? "page" : undefined}
                className={`group shrink-0 min-h-11 md:min-h-9 inline-flex items-center gap-2 text-xs font-bold tracking-widest uppercase pl-1.5 pr-3 py-1 rounded-md border transition-all ${
                  active
                    ? "bg-[linear-gradient(180deg,rgba(57,255,20,0.2),rgba(57,255,20,0.06))] border-[#39FF14]/60 text-[#39FF14] shadow-[0_0_16px_rgba(57,255,20,0.3),inset_0_1px_0_rgba(255,255,255,0.15)]"
                    : "bg-[linear-gradient(180deg,rgba(255,255,255,0.05),rgba(0,0,0,0.25))] border-white/10 text-white/60 shadow-[inset_0_1px_0_rgba(255,255,255,0.06)] hover:border-[#39FF14]/40 hover:text-[#39FF14]"
                }`}
              >
                <span
                  aria-hidden="true"
                  className={`inline-flex items-center justify-center min-w-[22px] h-[22px] px-1 rounded text-xs font-black tabular-nums ${
                    active ? "bg-[#39FF14] text-black" : "bg-black/40 text-white/50 group-hover:text-[#39FF14]/80"
                  }`}
                >
                  {String(i + 1).padStart(2, "0")}
                </span>
                {b.title}
              </Link>
            );
          })}
        </EdgeFadeRow>
      </nav>

      {/* Season switcher: All time, this year, then each year and quarter that has games. It keeps the board you're on. */}
      <nav aria-label="Season" className="mt-1 mb-4 shrink-0 min-w-0">
        <EdgeFadeRow current={seasonShown ?? "all"} className={`${STRIP} items-center py-1 -my-1`}>
          {seasons.map((s) => {
            const active = s.id === seasonShown;
            const href = hrefFor(board.slug, s.id);
            return (
              <Link
                key={s.id ?? "all"}
                href={href}
                prefetch={false}
                scroll={false}
                onNavigate={(e) => {
                  // Lit and centred at once; the boards dim until the season's arrive.
                  e.preventDefault();
                  startWaiting(() => {
                    showSeason(s.id);
                    router.replace(href, { scroll: false });
                  });
                }}
                aria-current={active ? "page" : undefined}
                className={`relative before:absolute before:inset-x-0 before:-inset-y-1 shrink-0 min-h-9 inline-flex items-center gap-1.5 text-xs font-bold tracking-widest uppercase px-3 py-1.5 rounded-full border transition-all ${
                  active
                    ? "bg-[linear-gradient(135deg,rgba(57,255,20,0.22),rgba(57,255,20,0.06))] border-[#39FF14]/60 text-[#39FF14] shadow-[0_0_14px_rgba(57,255,20,0.25),inset_0_1px_0_rgba(255,255,255,0.12)]"
                    : s.kind === "quarter"
                      ? "bg-black/20 border-white/5 text-white/55 hover:border-[#39FF14]/40 hover:text-[#39FF14]"
                      : "bg-black/30 border-white/10 text-white/60 hover:border-[#39FF14]/40 hover:text-[#39FF14]"
                }`}
              >
                <span
                  aria-hidden="true"
                  className={`w-1.5 h-1.5 rounded-full ${
                    active ? "bg-[#39FF14] shadow-[0_0_6px_#39FF14]" : s.kind === "quarter" ? "bg-white/15" : s.kind === "year" ? "bg-yellow-300/50" : "bg-white/30"
                  }`}
                />
                {s.label}
              </Link>
            );
          })}
        </EdgeFadeRow>
      </nav>

      <p className="sr-only" aria-live="polite">{from ? board.title : ""}</p>

      {/* The board and its title. Swipe it sideways for the next one. pan-y leaves up and down to the page. */}
      <motion.div
        key={board.slug}
        initial={from && !reduceMotion ? { x: from * 56, opacity: 0 } : false}
        animate={{ x: 0, opacity: 1 }}
        transition={{ duration: 0.24, ease: [0.22, 0.8, 0.3, 1] }}
        drag="x"
        dragDirectionLock
        dragConstraints={{ left: 0, right: 0 }}
        dragElastic={{ left: at === boards.length - 1 ? 0.06 : 0.45, right: at === 0 ? 0.06 : 0.45 }}
        onDragStart={() => (swiped.current = true)}
        onDragEnd={letGo}
        // A swipe that ends on a player isn't a tap on them.
        onClickCapture={(e) => swiped.current && (e.preventDefault(), e.stopPropagation())}
        aria-busy={waiting}
        className={`shrink-0 [touch-action:pan-y] ${waiting ? "[&>*]:opacity-45" : ""} [&>*]:transition-opacity`}
      >
        {/* Header plaque: the award's own picture, engraved title, gold-into-green foil */}
        <div className="relative mb-4 shrink-0 rounded-2xl border border-white/10 bg-white/5 backdrop-blur-xl overflow-hidden shadow-[0_10px_40px_rgba(0,0,0,0.35)]">
          <span
            aria-hidden="true"
            className="pointer-events-none absolute top-0 inset-x-6 h-px bg-[linear-gradient(to_right,transparent,rgba(250,204,21,0.75)_30%,rgba(255,255,255,0.45)_50%,rgba(57,255,20,0.7)_70%,transparent)]"
          />
          <span
            aria-hidden="true"
            className="pointer-events-none absolute inset-0"
            style={{
              background: `radial-gradient(ellipse at 100% 40%, rgba(${award.rgb},0.16), transparent 60%), radial-gradient(ellipse at 0% 0%, rgba(250,204,21,0.08), transparent 55%)`,
            }}
          />
          <div className="relative flex items-center gap-3 md:gap-4 p-4 md:p-5">
            {/* On phones it sits behind the words on the right; from sm up it leads on the left. */}
            <span aria-hidden="true" className="plaque-picture" data-off-edge={award.picture === "sleeve" || undefined}>
              <Picture name={award.picture} eager />
            </span>
            <div className="over-picture relative min-w-0">
              <p className="flex items-center gap-2 text-xs font-black tracking-widest uppercase mb-1">
                <span className="text-[#39FF14]">Leaderboards</span>
                <span aria-hidden="true" className="w-1 h-1 rounded-full bg-white/30" />
                <span className="text-yellow-300/80 truncate">{season ? season.label : "All time"}</span>
              </p>
              <h1 className="max-w-[69%] sm:max-w-none text-2xl md:text-4xl font-black tracking-tight uppercase leading-none bg-gradient-to-b from-white to-white/70 bg-clip-text text-transparent [text-shadow:none]">
                {board.title}
              </h1>
              <p className="max-w-[67%] sm:max-w-none text-white/72 text-base text-pretty mt-2">
                {board.subtitle}
                {season ? ` ${season.label} only.` : ""}
              </p>
            </div>
          </div>
        </div>

        {isRichList && standings}

        {season && !isRichList && board.rows.length === 0 && (
          <div className="relative mb-4 shrink-0 rounded-2xl border border-dashed border-white/15 bg-white/[0.03] backdrop-blur-xl px-4 py-8 flex flex-col items-center text-center">
            {/* An empty podium */}
            <div aria-hidden="true" className="flex items-end gap-1 mb-3 opacity-60">
              <span className="w-8 h-5 rounded-t border border-b-0 border-dashed border-white/20" />
              <span className="w-8 h-8 rounded-t border border-b-0 border-dashed border-yellow-300/30 flex items-start justify-center pt-1">
                <Trophy size={12} className="text-yellow-300/40" />
              </span>
              <span className="w-8 h-3.5 rounded-t border border-b-0 border-dashed border-white/20" />
            </div>
            <p className="text-sm font-bold text-white/60">The podium&apos;s empty</p>
            <p className="text-sm text-white/55 mt-1">Nobody qualifies for this board in {season.label} yet.</p>
          </div>
        )}

        {/* A season's table already ranks everyone by profit, so that view goes straight to the chips. */}
        {board.rows.length > 0 && !(isRichList && season) && (
          <LeaderboardRace
            // A new season starts the race again. (A new board does too: it's a new swipe.)
            key={season?.id ?? "all"}
            rows={board.rows}
            avatarMap={avatarMap}
            taglineMap={taglineMap}
            metricLabel={board.metricLabel}
          />
        )}

        {isRichList && profits}
      </motion.div>

      <div className="mb-4 shrink-0 grid grid-cols-2 gap-2">
        <NextBoard way="back" board={boards[at - 1]} onPick={() => pick(at - 1)} />
        <NextBoard way="on" board={boards[at + 1]} onPick={() => pick(at + 1)} />
      </div>
    </>
  );
}

function NextBoard({ way, board, onPick }: { way: "back" | "on"; board?: LeaderboardCategory; onPick: () => void }) {
  if (!board) return <span />;
  const on = way === "on";
  return (
    <button
      type="button"
      onClick={onPick}
      className={`min-h-12 min-w-0 flex items-center gap-2 px-3 rounded-xl border border-white/10 bg-white/5 text-white/70 hover:text-[#39FF14] hover:border-[#39FF14]/40 transition-colors ${on ? "justify-end text-right" : "text-left"}`}
    >
      {!on && <ChevronLeft size={18} aria-hidden="true" className="shrink-0 text-[#39FF14]" />}
      <span className="min-w-0">
        <span className="block text-xs text-white/55">{on ? "Next" : "Back to"}</span>
        <span className="block truncate text-sm font-bold text-white">{board.title}</span>
      </span>
      {on && <ChevronRight size={18} aria-hidden="true" className="shrink-0 text-[#39FF14]" />}
    </button>
  );
}
