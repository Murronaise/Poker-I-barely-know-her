"use client";

// The home page. Shared numbers (games, avatars, who has an account) arrive as props from the server page
// (src/app/page.tsx), so they are in the HTML on first paint with no Supabase calls from the phone. So is what
// the next game starts from. Personal bits (your own screens, the host's money line, your vote) still load in the
// browser, inside their own components.

import { useEffect, useMemo } from "react";
import { Brass } from "@/components/icons";
import Link, { useAddress } from "@/lib/groups/nav";
import { useIsMounted } from "@/lib/use-hydration";
import AdminLedgerSummary from "@/components/AdminLedgerSummary";
import YearlyRecapBanner from "@/components/YearlyRecapBanner";
import QuarterWrapBanner from "@/components/QuarterWrapBanner";
import Row, { Heading, ROW, RowWords } from "@/components/vault/Row";
import { boardPicture } from "@/components/vault/boards";
import { nightsInOrder, placings, type PointsNight } from "@/lib/points-night";
import { type HistoricalGame } from "@/lib/historical-games";
import { setGameStoreCache } from "@/lib/game-store";
import { aliasMapFromPairs, applyAliasesToGames, canonicalisePlayerName } from "@/lib/player-aliases";
import { getStoredPlayers } from "@/lib/local-store";
import GameAlertsCard from "@/components/home/GameAlertsCard";
import BalanceChip from "@/components/home/BalanceChip";
import HomeScreen from "@/components/home/HomeScreen";
import { useChipStacks } from "@/components/home/use-chip-stacks";
import { yearOnHome } from "@/components/home/home-year";
import { useNextGame } from "@/components/home/use-next-game";
import { nightPart } from "@/components/home/night-bits";
import { useMyPlayerName } from "@/components/home/use-my-player-name";
import KeepSpace from "@/components/home/KeepSpace";
import { computeLifetimeStats, standing } from "@/components/home/lifetime-stats";
import { SignedInUserProvider } from "@/components/home/SignedInUserContext";
import { formatStartTime, gameDateKey } from "@/lib/format";
import { formatMoney } from "@/lib/money";
import { nameNights } from "@/lib/playable-weekends";
import { useIsAdmin } from "@/lib/use-is-admin";
import { useLiveGameLink } from "@/lib/use-live-game-link";
import type { NextGameData } from "@/lib/next-game-data";
import css from "./home.module.css";

const GUTTER = "px-5";

type Props = {
  /** Effective games, newest first, from the server cache. */
  initialGames: HistoricalGame[];
  /** When every points night was, as "2026-12-05". */
  pointsDates: string[];
  /** The last few points nights, newest first. */
  recentPointsNights: PointsNight[];
  /** Admin name merges as [alias, canonical] pairs; applied to every stat below. */
  aliasPairs: [string, string][];
  avatarMap: Record<string, string>;
  /** Who tops the four boards shown here. */
  boards: { slug: string; title: string; counts: string; player: string; value: string }[];
  /** Player names that have an account (user_directory). */
  registeredNames: string[];
  /** What the next-game card starts from, or null if it couldn't be read. */
  nextGame: NextGameData | null;
  /** When the server rendered this (ISO), so the first client render matches. */
  renderedAt: string;
};

// Resolves the signed-in user once (SignedInUserProvider) and shares it with
// every personal-bits component below instead of each calling
// getSignedInUser()/subscribing to auth changes on its own (backlog D5).
// The provider wraps DashboardContent rather than this component itself,
// because DashboardContent is where `useMyPlayerName()` (and the other
// context consumers it renders) actually run.
export default function Dashboard(props: Props) {
  return (
    <SignedInUserProvider>
      <DashboardContent {...props} />
    </SignedInUserProvider>
  );
}

function DashboardContent({ initialGames, pointsDates, recentPointsNights, aliasPairs, avatarMap, boards, registeredNames, nextGame, renderedAt }: Props) {
  const myPlayerName = useMyPlayerName();
  // False for the server render and the first (hydrating) client render, so
  // both match exactly; browser-only extras apply from the next render.
  const mounted = useIsMounted();

  // Same clock as the server until mounted, then the real time.
  const now = useMemo(() => (mounted ? new Date() : new Date(renderedAt)), [mounted, renderedAt]);

  const rawGames = initialGames;

  // Warm the browser-side games cache so other pages that still read it
  // (games list, history) open instantly. This gets the games with names as
  // written on the night: money screens read this cache and must not see
  // merged names.
  useEffect(() => {
    setGameStoreCache(rawGames);
  }, [rawGames]);

  // Everything on this page is a stat, so it uses the games with name merges
  // applied ("Tobby" and "Toby" are one player).
  const aliasMap = useMemo(() => aliasMapFromPairs(aliasPairs), [aliasPairs]);
  const games = useMemo(
    () => applyAliasesToGames(rawGames, aliasMap),
    [rawGames, aliasMap],
  );

  const nextGameStart = useMemo(() => (nextGame ? { data: nextGame, renderedAt } : null), [nextGame, renderedAt]);

  const lifetimeStats = useMemo(() => computeLifetimeStats(games), [games]);

  const seedPlayerNamesLower = useMemo(() => {
    return new Set(games.flatMap((g) => g.players.map((p) => p.name.toLowerCase())));
  }, [games]);

  // Extra players that exist on /players but aren't in game history — fresh
  // signups (from the server) and, after mount, locally-added test accounts.
  const registeredExtra = useMemo(() => {
    const extra = new Set<string>();
    registeredNames.forEach((n) => {
      const lower = n.toLowerCase();
      if (!seedPlayerNamesLower.has(lower)) extra.add(lower);
    });
    return extra;
  }, [registeredNames, seedPlayerNamesLower]);
  const localExtraCount = useMemo(() => {
    if (!mounted) return 0;
    let count = 0;
    getStoredPlayers().forEach((p) => {
      const lower = p.name.toLowerCase();
      if (!seedPlayerNamesLower.has(lower) && !registeredExtra.has(lower)) count++;
    });
    return count;
  }, [mounted, seedPlayerNamesLower, registeredExtra]);

  const totalPlayerCount = seedPlayerNamesLower.size + registeredExtra.size + localExtraCount;

  const me = myPlayerName ? canonicalisePlayerName(myPlayerName, aliasMap) : null;
  // As it's spelt in the games, whatever the capitals on the account.
  const played = me ? (lifetimeStats.find((p) => p.name.toLowerCase() === me.toLowerCase())?.name ?? null) : null;
  const onHome = useMemo(() => yearOnHome(games, now), [games, now]);
  const { stacks, race } = useChipStacks({ onHome, me: played, avatarMap });

  const live = useLiveGameLink();
  const isAdmin = useIsAdmin();
  const { loading: nextLoading, next } = useNextGame(gameDateKey(rawGames[0]?.date), nextGameStart);
  const calendar = useAddress("/api/calendar.ics");

  const recent = nightsInOrder(games.slice(0, 4), recentPointsNights).slice(0, 4);

  return (
    <main className="flex-1 flex flex-col md:min-h-0 md:overflow-y-auto bg-[#070909] text-white">
      <h1 className="sr-only">Home</h1>
      <div className="mx-auto w-full max-w-[520px] pb-8">
        <div className={css.wall}>
          <div className={css.scene}>
            {/* eslint-disable-next-line @next/next/no-img-element -- it's the room itself, at its own size */}
            <img src="/vault/home.webp" alt="" className={css.room} fetchPriority="high" />
            <HomeScreen
              me={played}
              games={games}
              onHome={onHome}
              standing={played ? standing(played, lifetimeStats) : null}
              playerCount={totalPlayerCount}
              nightCount={games.length + pointsDates.length}
              next={next}
              nextLoading={nextLoading}
            />
            {stacks}
          </div>
        </div>

        <div className={GUTTER}>
          {race ?? (
            <div className="py-3">
              <h2 className="text-[19px] font-bold">{games.length ? "One night down" : "Ready for your first night?"}</h2>
              <p className="mt-1 text-[15px] text-[#C9C4B8]">{games.length ? "One more and the season race begins." : "Everything on this page fills itself in as you play."}</p>
            </div>
          )}
        </div>

        {recent.length > 0 && (
          <section aria-label="Recent nights" className="mt-5">
            <div className={GUTTER}>
              <Heading more={{ href: "/games", label: "All of them" }}>Recent nights</Heading>
            </div>
            <div className={css.boxes}>
              {[recent.slice(0, 2), recent.slice(2, 4)].map(
                (two, row) =>
                  two.length > 0 && (
                    <div key={row} className={css.pair}>
                      {two.map((n, i) => (
                        <NightBox key={"game" in n ? n.game.id : n.night.id} night={n} left={29 + i * 193} />
                      ))}
                    </div>
                  ),
              )}
            </div>
          </section>
        )}

        {boards.length > 0 && (
          <section aria-label="Top of the boards" className={`mt-6 ${GUTTER}`}>
            <Heading more={{ href: "/leaderboards", label: "All boards" }}>Top of the boards</Heading>
            {boards.map((m) => (
              <Link key={m.slug} href={`/leaderboards?category=${m.slug}`} className={ROW}>
                {/* eslint-disable-next-line @next/next/no-img-element -- small, already the right size */}
                <img src={boardPicture(m.slug)} alt="" width={62} height={62} loading="lazy" className="-my-1 shrink-0" />
                <RowWords title={m.title} detail={`${m.player}. ${m.counts}`} />
                <span className="shrink-0 text-[19px] font-bold text-[#7DFF62]">{m.value}</span>
              </Link>
            ))}
          </section>
        )}

        <section aria-label="Tonight and next" className={`mt-6 ${GUTTER}`}>
          <Heading>Tonight and next</Heading>
          {live && <Row icon="games" title={live.role === "host" ? "Your game's running" : "Game on now"} detail={live.role === "host" ? "Pick up where you left off" : "Stacks, rebuys, busts and the clock, live"} end={live.role === "host" ? "Back to the table" : "Watch"} href={live.href} />}
          {next?.kind === "confirmed" ? (
            <Row
              icon="polls"
              title={nightPart(next.dateIso, { weekday: "short", day: "numeric", month: "short" })}
              detail={`Next game${next.startTime ? `, ${formatStartTime(next.startTime)}` : ""}. ${next.countdown}, ${next.yes ? `${next.yes} in` : "nobody in yet"}`}
              end={next.myVote === "yes" ? "You're in" : next.myVote === "maybe" ? "Still a maybe?" : next.myVote === "no" ? "You're out" : "Are you in?"}
              tone={next.myVote === "maybe" ? "wait" : next.myVote === "no" ? "plain" : "go"}
              href={`/games/poll?date=${next.dateIso}`}
            />
          ) : (
            <Row
              icon="polls"
              title={next?.kind === "open" && next.leader ? (next.leader.nights.length > 1 ? `${nameNights(next.leader.nights, { weekday: "short", joiner: "or" })}?` : `${nameNights(next.leader.nights)}'s in front`) : next ? "When can you play?" : "No game planned"}
              detail={next?.kind === "open" && next.leader ? `Next game isn't set yet. ${next.leader.yes} in${next.leader.nights.length > 1 ? " for each" : ""}` : next ? "Nobody's in yet. Be the first." : "Dates show up here once there's a calendar"}
              end={next?.kind === "open" && next.voted ? "See the votes" : next ? "Pick your nights" : "Open polls"}
              href="/games/poll"
            />
          )}
          <KeepSpace id="ledger">
            <AdminLedgerSummary games={rawGames} />
          </KeepSpace>
          <KeepSpace id="mine">
            {/* You owe the host, or they owe you. Nothing while it loads, or when you're square. */}
            {myPlayerName && <BalanceChip />}
            {myPlayerName && <GameAlertsCard />}
          </KeepSpace>
          <KeepSpace id="start" notNow={!!live}>
            {isAdmin && !live && <Row icon="games" title="Start a new game" detail="Pick who is playing and deal" href="/games/create" />}
          </KeepSpace>
          <QuarterWrapBanner games={games} now={now} />
          <YearlyRecapBanner games={games} now={now} />
          {/* A plain link: it's a feed, not a page. */}
          <a href={calendar} target="_blank" rel="noopener noreferrer" className={ROW}>
            <Brass name="dates" size={27} />
            <RowWords title="Add game nights to my calendar" detail="New dates turn up there by themselves" />
          </a>
        </section>
      </div>
    </main>
  );
}

function NightBox({ night, left }: { night: { game: HistoricalGame } | { night: PointsNight }; left: number }) {
  const style = { left: `calc(${left} * var(--u))` };
  if ("night" in night) {
    const { id, playedAt, players } = night.night;
    const won = placings(players, night.night.startingChips)[0];
    return (
      <Link href={`/games/points/${id}`} className={css.box} style={style}>
        <small>{formatBoxDate(playedAt)}</small>
        <span>{won?.name ?? "Points night"}</span>
        <b>Points</b>
      </Link>
    );
  }
  const g = night.game;
  const best = [...g.players].sort((a, b) => b.cashOut - b.buyIn - (a.cashOut - a.buyIn))[0];
  if (!best) return null;
  return (
    <Link href={`/games/history/${g.id}`} className={css.box} style={style} aria-label={`${g.date}: ${best.name} won ${formatMoney(best.cashOut - best.buyIn)} from a ${formatMoney(g.totalPot)} pot`}>
      <small>{formatBoxDate(gameDateKey(g.date) || g.date)}</small>
      <span>{best.name}</span>
      <b>{formatMoney(best.cashOut - best.buyIn, { short: true })}</b>
    </Link>
  );
}

/** "Fri 4 Dec", with the year once it isn't this one's. */
function formatBoxDate(when: string): string {
  const key = gameDateKey(when);
  const year = key.slice(0, 4);
  return `${nightPart(key, { weekday: "short", day: "numeric", month: "short" })}${year === String(new Date().getFullYear()) ? "" : ` ${year.slice(2)}`}`;
}
