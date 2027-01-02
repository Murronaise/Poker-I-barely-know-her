"use client";

// The boards on the Leaderboards page. They all arrive together, so changing
// board never waits for the server: pick one from the list, swipe sideways, or
// use the two arrows. Tap the trophy to see it full screen. Seasons still come
// from the server.
// The address keeps up, so a board can be shared or reloaded, but Back leaves
// the page rather than going through everything you looked at.

import Link, { useRouter } from "@/lib/groups/nav";
import { useSearchParams } from "next/navigation";
import { useEffect, useOptimistic, useRef, useState, useTransition, type CSSProperties, type ReactNode } from "react";
import { motion, useReducedMotion, type PanInfo } from "framer-motion";
import { Brass, ChevronLeft, ChevronRight, Maximize2 } from "@/components/icons";
import BackLink from "@/components/BackLink";
import EdgeFadeRow from "@/components/EdgeFadeRow";
import StandingsReplayButton from "@/components/StandingsReplay";
import { SignedInUserProvider } from "@/components/home/SignedInUserContext";
import { useMyPlayerName } from "@/components/home/use-my-player-name";
import { boardPicture } from "@/components/vault/boards";
import { WORDS } from "@/components/vault/kit";
import TrophyStage from "@/components/vault/TrophyStage";
import type { LeaderboardCategory } from "@/lib/leaderboard-data";
import { aliasMapFromPairs, canonicalisePlayerName } from "@/lib/player-aliases";
import { MIN_NIGHTS_FOR_CHAMPION, type SeasonResult } from "@/lib/seasons";
import type { ReplayNight } from "@/lib/standings-replay";
import AllBoards from "./AllBoards";
import Places, { boardPlaces, seasonPlaces } from "./Places";
import TrophyFull from "./TrophyFull";

/** The board you land on. */
const RICH_LIST = "overall-leader";

const hrefFor = (slug: string, season: string | null) => `/leaderboards?category=${slug}${season ? `&season=${season}` : ""}`;
const onStand = (slug: string) => boardPicture(slug).replace("/boards/", "/boards/big/");

type Props = {
  /** Every board, in order. */
  boards: LeaderboardCategory[];
  /** The season that's picked, with its own table. Null for all time. */
  season: SeasonResult | null;
  seasons: { id: string | null; label: string }[];
  aliasPairs: [string, string][];
  avatarMap: Record<string, string | null | undefined>;
  taglineMap: Record<string, string | null | undefined>;
  /** The chips chart, which only goes with the profit board. */
  profits: ReactNode;
  /** What each player won or lost each night, for the replay on the profit board. */
  nights: ReplayNight[];
  /** Where to go next, under every board. */
  more: ReactNode;
};

// Who's logged in is asked once, to light up their own row.
export default function Boards(props: Props) {
  return (
    <SignedInUserProvider>
      <FlipBoard {...props} />
    </SignedInUserProvider>
  );
}

function FlipBoard({ boards, season, seasons, aliasPairs, avatarMap, taglineMap, profits, nights, more }: Props) {
  const router = useRouter();
  const reduceMotion = useReducedMotion();
  const asked = useSearchParams().get("category") ?? RICH_LIST;
  const at = Math.max(0, boards.findIndex((b) => b.slug === asked));
  const board = boards[at];
  const isRichList = board.slug === RICH_LIST;
  const seasonId = season?.season.id ?? null;
  const label = season?.season.label ?? "All time";
  const myName = useMyPlayerName();
  const me = myName ? canonicalisePlayerName(myName, aliasMapFromPairs(aliasPairs)).toLowerCase() : null;

  // Which side the next board comes in from: 1 from the right, -1 from the left, 0 on arrival.
  const [from, setFrom] = useState(0);
  const [listing, setListing] = useState(false);
  const [full, setFull] = useState(false);
  const [waiting, startWaiting] = useTransition();
  const [seasonShown, showSeason] = useOptimistic(seasonId);
  const top = useRef<HTMLDivElement>(null);
  const swiped = useRef(false);

  const around = (step: number) => (at + step + boards.length) % boards.length;
  const pick = (i: number, way: number) => {
    if (i === at) return;
    setFrom(way);
    window.history.replaceState(null, "", hrefFor(boards[i].slug, seasonId));
    // A long way down? Start the new board from its top.
    if (top.current!.getBoundingClientRect().top < 0) top.current!.scrollIntoView({ behavior: "instant" });
  };
  const turn = (step: 1 | -1) => pick(around(step), step);

  // Have the objects either side ready, so a swipe never shows an empty stand.
  useEffect(() => {
    for (const step of [-1, 1]) new Image().src = onStand(boards[(at + step + boards.length) % boards.length].slug);
  }, [at, boards]);

  // Nothing follows the finger: the next board slides in once it lets go.
  const sideways = ({ offset }: PanInfo) => Math.abs(offset.x) > 12 && Math.abs(offset.x) > Math.abs(offset.y);
  const letGo = (_: unknown, info: PanInfo) => {
    setTimeout(() => (swiped.current = false), 0);
    if (sideways(info) && (Math.abs(info.offset.x) > 70 || Math.abs(info.velocity.x) > 450)) turn(info.offset.x < 0 ? 1 : -1);
  };

  const line = `${board.subtitle}${season ? ` ${label} only.` : ""}`;
  const places = isRichList && season ? seasonPlaces(season) : boardPlaces(board.rows);
  const beside = (step: 1 | -1) => (
    <button
      key={boards[around(step)].slug}
      type="button"
      tabIndex={-1}
      aria-hidden="true"
      onClick={() => turn(step)}
      className={`absolute bottom-[12%] w-[17.5%] overflow-hidden brightness-[0.45] saturate-[0.8] transition-[filter] hover:brightness-75 ${step < 0 ? "left-0" : "right-0"}`}
    >
      {/* eslint-disable-next-line @next/next/no-img-element -- a small fixed file */}
      <img src={boardPicture(boards[around(step)].slug)} alt="" draggable={false} className={`w-[135%] max-w-none ${step < 0 ? "-ml-[35%]" : ""}`} />
    </button>
  );
  const arrow = (step: 1 | -1) => (
    <button type="button" onClick={() => turn(step)} aria-label={`${step < 0 ? "Back to" : "Next:"} ${boards[around(step)].title}`} className="grid size-12 shrink-0 place-items-center text-white hover:text-[#7DFF62]">
      {step < 0 ? <ChevronLeft size={26} aria-hidden="true" /> : <ChevronRight size={26} aria-hidden="true" />}
    </button>
  );

  return (
    <div className="relative mx-auto flex w-full max-w-[520px] flex-1 flex-col">
      <div ref={top} className="absolute inset-x-0 -top-16 md:top-0" />
      <motion.div
        onPan={(_, info) => {
          if (sideways(info)) swiped.current = true;
        }}
        onPanEnd={letGo}
        // A swipe that ends on a player isn't a tap on them.
        onClickCapture={(e) => swiped.current && (e.preventDefault(), e.stopPropagation())}
        style={{ "--from": reduceMotion ? 0 : `${from * 90}px` } as CSSProperties}
        className="[touch-action:pan-y]"
      >
        <TrophyStage src={onStand(board.slug)} tall fixed>
          {beside(-1)}
          {beside(1)}
          <button key={`${board.slug} full`} type="button" onClick={() => setFull(true)} aria-label={`See the ${board.title} trophy full screen`} className="absolute inset-y-0 left-[24.4%] w-[51.2%] cursor-zoom-in">
            <span className="absolute bottom-3 right-0 grid size-9 place-items-center rounded-full bg-black/60 text-[#E8C98F] shadow-[inset_0_0_0_1px_rgba(232,201,143,0.5)]">
              <Maximize2 size={17} aria-hidden="true" />
            </span>
          </button>
        </TrophyStage>

        <div className="flex items-start px-2 pt-2 text-center">
          {arrow(-1)}
          <div className="min-w-0 flex-1" aria-live="polite">
            <h2 className="text-[26px] font-bold leading-tight text-balance">{board.title}</h2>
            <p className="mt-1 text-[15px] leading-snug text-[#C9C4B8] text-pretty">
              {line}
            </p>
          </div>
          {arrow(1)}
        </div>

        <motion.div
          key={board.slug}
          initial={from && !reduceMotion ? { x: from * 46, opacity: 0 } : false}
          animate={{ x: 0, opacity: 1 }}
          transition={{ duration: 0.3, ease: [0.2, 0.8, 0.2, 1] }}
          aria-busy={waiting}
          className={`px-5 ${waiting ? "[&>*]:opacity-45" : ""} [&>*]:transition-opacity`}
        >
          {isRichList && season && (
            <p className="mt-2 text-center text-balance text-[14.5px] text-[#C9C4B8]">
              {season.season.months && `${season.season.months}, `}
              {season.gameCount} {season.gameCount === 1 ? "night" : "nights"}, {season.finished ? "finished" : "still going"}. It takes {MIN_NIGHTS_FOR_CHAMPION} nights to {season.finished ? "win" : "lead"} it.
            </p>
          )}
          {places.length > 0 ? (
            <>
              <p className="mt-3 flex justify-between border-b border-white/[0.08] pb-1.5 text-[14.5px] font-semibold text-[#C9C4B8]">
                <span>
                  {places.length} {places.length === 1 ? "player" : "players"}
                </span>
                <span>{board.metricLabel}</span>
              </p>
              <Places places={places} me={me} avatarMap={avatarMap} taglineMap={taglineMap} />
            </>
          ) : (
            <p className="px-4 py-10 text-center text-[17px] leading-snug text-[#C9C4B8]">{season ? `Nobody qualifies for this board in ${label} yet.` : "Nobody yet. This fills itself in as you play."}</p>
          )}
          {isRichList && profits}
          {more}
        </motion.div>
      </motion.div>

      <div className="absolute inset-x-0 top-0 bg-gradient-to-b from-[#070909]/85 to-transparent px-5 pb-6 pt-1">
        <div className="flex min-h-11 items-center justify-between gap-3">
          <BackLink fallbackHref="/" fallbackLabel="Home" short className="min-w-0" />
          <button type="button" onClick={() => setListing(true)} className={`shrink-0 ${WORDS}`}>
            <Brass name="list" size={20} />
            All {boards.length}
          </button>
        </div>
        <h1 className="text-[26px] font-bold leading-tight">Leaderboards</h1>
      </div>

      {/* Which nights, always in reach. It keeps the board you're on. */}
      <div className="sticky bottom-[calc(4rem+env(safe-area-inset-bottom))] z-20 mt-auto flex items-center gap-2 bg-[#070909] px-3 pb-3 pt-2 shadow-[0_-10px_14px_#070909] md:bottom-0">
        <nav aria-label="Which nights" className="min-w-0 flex-1 overflow-hidden rounded-[14px] bg-black/40 p-[3px] shadow-[inset_0_0_0_1px_rgba(255,255,255,0.1)]">
          <EdgeFadeRow current={seasonShown ?? "all"} className="flex overflow-x-auto overscroll-x-contain [scrollbar-width:none]">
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
                    // Lit and centred at once; the board dims until the season's arrives.
                    e.preventDefault();
                    startWaiting(() => {
                      showSeason(s.id);
                      router.replace(href, { scroll: false });
                    });
                  }}
                  aria-current={active ? "page" : undefined}
                  className={`inline-flex min-h-11 shrink-0 grow items-center justify-center whitespace-nowrap rounded-[11px] px-3 text-[14.5px] font-bold transition-colors ${
                    active ? "bg-[#15300F] text-[#7DFF62] shadow-[inset_0_0_0_1.5px_#7DFF62]" : "text-[#C9C4B8] hover:text-white"
                  }`}
                >
                  {s.label}
                </Link>
              );
            })}
          </EdgeFadeRow>
        </nav>
        {isRichList && <StandingsReplayButton nights={nights} label={label} avatarMap={avatarMap} />}
      </div>

      {full && <TrophyFull src={onStand(board.slug)} title={board.title} line={line} onClose={() => setFull(false)} />}

      {listing && (
        <AllBoards
          boards={boards}
          at={at}
          avatarMap={avatarMap}
          onClose={() => setListing(false)}
          onPick={(i) => {
            setListing(false);
            pick(i, i > at ? 1 : -1);
          }}
        />
      )}
    </div>
  );
}
