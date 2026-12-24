"use client";

import Link from "next/link";
import { SkeletonList } from "@/components/Skeleton";
import {
  Plus,
  History,
  Users,
  Clock,
  ChevronRight,
  Crown,
  Search,
  Vote,
  FlaskConical,
  MapPin,
} from "lucide-react";
import EmptyNote from "@/components/EmptyNote";
import { type HistoricalGame } from "@/lib/historical-games";
import { setGameStoreCache } from "@/lib/game-store";
import { getDeletedGameIds } from "@/lib/local-store";
import { useIsMounted } from "@/lib/use-hydration";
import { useIsAdmin } from "@/lib/use-is-admin";
import { useLiveGameLink } from "@/lib/use-live-game-link";
import StartNewGameConfirm from "@/components/StartNewGameConfirm";
import PageTitle from "@/components/PageTitle";
import KeepSpace from "@/components/home/KeepSpace";
import { SignedInUserProvider } from "@/components/home/SignedInUserContext";
import StatTile from "@/components/StatTile";
import ChipRack from "@/components/ChipRack";
import { useState, useEffect, useMemo } from "react";
import { computeLedger, settlementsByGame } from "@/lib/ledger";
import { formatCurrency, formatGameDate, gameDateKey } from "@/lib/format";
import { averageDuration, busiestWeekday, firstYear, nightsByWeekday, weekdayIndex } from "@/lib/session-habits";
import PlayerAvatar from "@/components/PlayerAvatar";
import { rankTable, withGuests } from "@/lib/guests";
import {
  PotGauge,
  TicketDateStub,
  TicketPerforation,
  potChipCount,
  sessionStory,
  winnerShare,
} from "@/components/SessionTicket";
import { pointsNightDate, type PointsNight } from "@/lib/points-night";
import PointsNightTicket from "./PointsNightTicket";
import { OffSeason } from "@/components/festive/Festive";

type Props = {
  /** Effective games, newest first, from the server cache. */
  initialGames: HistoricalGame[];
  /** Newest first. */
  pointsNights: PointsNight[];
  avatarMap: Record<string, string>;
  /** [game_id, player_key] pairs ticked off as paid. */
  settlementPairs: [string, string, number | null][];
};

export default function GamesClient({ initialGames, pointsNights, avatarMap, settlementPairs }: Props) {
  // False for the server render and the first (hydrating) client render so
  // both match; the per-browser extras apply from the next render.
  const mounted = useIsMounted();
  // Legacy per-browser "deleted" list from before deletions were stored in
  // the database; empty for almost everyone.
  const games = useMemo(() => {
    if (!mounted) return initialGames;
    const localDeleted = getDeletedGameIds();
    return localDeleted.size > 0 ? initialGames.filter((g) => !localDeleted.has(g.id)) : initialGames;
  }, [mounted, initialGames]);
  const loaded = true;
  const settlements = useMemo(() => settlementsByGame(settlementPairs), [settlementPairs]);
  const [searchQuery, setSearchQuery] = useState("");
  const isAdminUser = useIsAdmin();
  const [selectId, setSelectId] = useState<string | null>(null);
  const [startNewGameConfirmOpen, setStartNewGameConfirmOpen] = useState(false);
  const live = useLiveGameLink();
  const hosting = live?.role === "host";
  // The host's running game, if there is one: "Start New Game" checks first.
  const resumableLiveGameId = hosting ? live.gameId : null;

  // Warm the browser-side games cache so other pages that still read it open instantly.
  useEffect(() => {
    setGameStoreCache(games);
  }, [games]);

  useEffect(() => {
    if (typeof window !== "undefined") {
      const params = new URLSearchParams(window.location.search);
      const selId = params.get("select");
      if (selId) {
        setTimeout(() => setSelectId(selId), 0);
      }
    }
  }, []);

  const unsettledGameIds = useMemo(() => {
    const unsettled = new Set<string>();
    computeLedger(games, settlements).forEach((entry) => {
      entry.unsettled.forEach((u) => unsettled.add(u.gameId));
    });
    return unsettled;
  }, [games, settlements]);

  useEffect(() => {
    if (selectId) {
      const timer = setTimeout(() => {
        const el = document.getElementById(`game-${selectId}`);
        if (el) {
          el.scrollIntoView({ behavior: "smooth", block: "center" });
        }
      }, 500);
      return () => clearTimeout(timer);
    }
  }, [selectId]);

  const summary = useMemo(() => {
    const total = games.length;
    const since = firstYear(games);
    const pot = games.reduce((sum, g) => sum + g.totalPot, 0);
    const busiest = busiestWeekday(games);
    return [
      {
        label: "Game nights",
        value: String(total + pointsNights.length),
        caption: since ? `since ${since}` : "none yet",
        picture: "lamp" as const,
        hue: "blue" as const,
      },
      {
        label: "Total pot",
        value: formatCurrency(pot),
        caption: total > 0 ? `${formatCurrency(pot / total)} a night` : "none yet",
        picture: "safe" as const,
        hue: "cyan" as const,
      },
      {
        label: "A night lasts",
        value: averageDuration(games) ?? "–",
        caption: "on average",
        picture: "hourglass" as const,
        hue: "blue" as const,
      },
      {
        label: "Usual night",
        value: busiest?.day ?? "–",
        caption: busiest ? `${busiest.nights} of ${total} night${total === 1 ? "" : "s"}` : "none yet",
        picture: <ChipRack nights={nightsByWeekday(games)} lit={busiest ? weekdayIndex(busiest.day) : -1} />,
        hue: "blue" as const,
      },
    ];
  }, [games, pointsNights]);

  const filteredGames = useMemo(() => games.filter(game => {
    if (!searchQuery) return true;
    const q = searchQuery.toLowerCase();
    if (game.date.toLowerCase().includes(q)) return true;
    // Everyone who sat at that table, one-night guests included.
    if (withGuests(game).players.some(p => p.name.toLowerCase().includes(q))) return true;
    return false;
  }), [games, searchQuery]);

  // Money nights and points nights in one list, newest first.
  const rows = useMemo(() => {
    const q = searchQuery.toLowerCase();
    const forPoints = pointsNights.filter(
      (n) => !q || formatGameDate(new Date(n.playedAt)).toLowerCase().includes(q) || n.players.some((p) => p.name.toLowerCase().includes(q)),
    );
    const list: ({ game: HistoricalGame } | { night: PointsNight })[] = [];
    let i = 0;
    for (const game of filteredGames) {
      while (i < forPoints.length && pointsNightDate(forPoints[i]) >= gameDateKey(game.date)) list.push({ night: forPoints[i++] });
      list.push({ game });
    }
    return [...list, ...forPoints.slice(i).map((night) => ({ night }))];
  }, [filteredGames, pointsNights, searchQuery]);

  // Pot chip stacks are sized against the biggest pot of ALL games, not just
  // the ones a search leaves visible: a night's stack then means the same
  // thing whatever you've typed, and doesn't jump as the filter changes.
  const potScale = useMemo(() => Math.max(0, ...games.map((g) => g.totalPot)), [games]);

  return (
    <main
      className="flex-1 flex flex-col md:min-h-0 md:overflow-hidden bg-[radial-gradient(circle_at_top,_rgba(57,255,20,0.05)_0%,_rgba(14,17,23,1)_60%)] text-[#FAFAFA] px-4 md:px-6 xl:px-12 py-5"
    >
      {/* Resume banner for a game already live — same copy/styling as the
          Home page's hero (HomeHero.tsx) so the message reads the same
          wherever a player sees it. Demotes "Start New Game" below. */}
      {live && (
        <Link
          href={live.href}
          className="group flex items-center gap-3 md:gap-4 rounded-2xl border backdrop-blur-xl px-4 md:px-5 py-4 md:py-5 transition-all mb-4 shrink-0 border-red-500/40 bg-red-500/10 hover:border-red-500/70 hover:bg-red-500/15 hover:shadow-[0_0_24px_rgba(239,68,68,0.3)]"
        >
          <span className="relative flex h-3 w-3 shrink-0" aria-hidden>
            <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-red-400 opacity-75" />
            <span className="relative inline-flex rounded-full h-3 w-3 bg-red-500" />
          </span>
          <div className="flex-1 min-w-0">
            <p className="text-[15px] md:text-lg font-black tracking-normal md:tracking-widest uppercase text-red-400">
              {hosting ? "Your game's running" : "Game on now"}
            </p>
            <p className="text-xs md:text-sm text-white/60">
              {hosting ? "Pick up where you left off." : "Stacks, rebuys, busts and the blind clock, live."}
            </p>
          </div>
          <span className="inline-flex items-center gap-1.5 text-xs md:text-sm font-black tracking-widest uppercase text-white/80 shrink-0">
            {hosting ? "Open table" : "Watch"}
            <ChevronRight size={16} aria-hidden="true" />
          </span>
        </Link>
      )}

      <div className="flex flex-col md:flex-row items-start md:items-center justify-between mb-5 gap-4 shrink-0">
        <PageTitle
          picture="top-nights"
          eyebrow="The card room"
          title="Game Nights"
          subtitle="Every night we've played, newest first."
        />

        <SignedInUserProvider>
        <KeepSpace id="games-buttons" className="w-full md:w-auto">
        <div className="flex flex-col sm:flex-row gap-2 w-full md:w-auto">
          {/* Phones reach Polls from the tab bar, so this shortcut is desktop-only. */}
          <Link
            href="/games/poll"
            className="hidden md:inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 hover:border-cyan-400/40 text-white/70 hover:text-cyan-400 font-bold text-base tracking-wide uppercase transition-colors"
          >
            <Vote size={18} />
            Polls
          </Link>

          {isAdminUser && (
            <Link
              href="/admin/test-games"
              title="Test games (admin)"
              className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 hover:border-amber-400/40 text-white/70 hover:text-amber-400 font-bold text-base tracking-wide uppercase transition-colors"
            >
              <FlaskConical size={18} />
              Tests
            </Link>
          )}

          {/* Admin only. Players used to see a greyed-out, locked copy of
              this button, which read as broken rather than "not for you".
              Demoted to a quiet secondary button (and intercepted with a
              confirm dialog instead of navigating straight away) while a
              game is already live — see StartNewGameConfirm. */}
          {isAdminUser ? (
            resumableLiveGameId ? (
              <button
                type="button"
                onClick={() => setStartNewGameConfirmOpen(true)}
                className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 hover:border-white/25 text-white/60 hover:text-white font-bold text-base tracking-wide uppercase transition-colors"
              >
                <Plus size={18} />
                Start New Game
              </button>
            ) : (
              <Link href="/games/create" className="w-full sm:w-auto">
                <button className="w-full relative group overflow-hidden rounded-xl p-[1px]">
                  <span className="absolute inset-0 bg-gradient-to-r from-[#39FF14] to-cyan-400 rounded-xl opacity-70 group-hover:opacity-100 transition-opacity blur-sm"></span>
                  <div className="relative bg-black/50 backdrop-blur-xl px-5 py-2.5 rounded-xl flex items-center justify-center gap-2 border border-white/10 group-hover:border-[#39FF14]/50 transition-colors">
                    <Plus className="text-[#39FF14]" size={18} />
                    <span className="font-bold text-base tracking-wide text-white group-hover:text-[#39FF14] transition-colors uppercase">
                      Start New Game
                    </span>
                  </div>
                </button>
              </Link>
            )
          ) : null}
        </div>
        </KeepSpace>
        </SignedInUserProvider>
      </div>

      {/* Summary Stats */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-2 md:gap-3 mb-4 shrink-0">
        {summary.map((s) => (
          <StatTile key={s.label} label={s.label} value={s.value} caption={s.caption} picture={s.picture} hue={s.hue} ready={loaded} />
        ))}
      </div>

      <div className="md:flex-1 md:min-h-0 bg-white/5 backdrop-blur-xl border border-white/10 rounded-2xl flex flex-col md:overflow-hidden">
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between px-5 py-3 border-b border-white/10 shrink-0 gap-3">
          <div className="flex items-center gap-3">
            <History className="text-[#39FF14]" size={18} />
            <h2 className="text-base md:text-lg font-black tracking-widest uppercase">Past Sessions</h2>
          </div>
          <div className="flex items-center gap-4 w-full sm:w-auto justify-between sm:justify-end">
            <div className="relative w-full sm:w-auto">
              <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-white/50" />
              <input
                type="text"
                placeholder="Search date, player..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="bg-black/20 border border-white/10 rounded-lg pl-8 pr-3 py-1.5 text-sm text-white placeholder-white/50 focus:outline-none focus:border-[#39FF14]/50 focus:ring-1 focus:ring-[#39FF14]/50 transition-all w-full sm:w-[200px]"
              />
            </div>
            <span className="hidden md:inline text-xs text-white/60 font-mono uppercase tracking-widest shrink-0">
              {rows.length} night{rows.length === 1 ? "" : "s"}
            </span>
          </div>
        </div>

        {/* auto-rows-max: rows keep their full height and the list scrolls,
            instead of being squashed to fit a short window. */}
        <div className="md:flex-1 md:min-h-0 md:overflow-auto p-3 md:p-4 grid auto-rows-max gap-3">
          {!loaded ? (
            <SkeletonList rows={4} />
          ) : rows.length > 0 ? (
            rows.map((row) => {
            if ("night" in row) return <PointsNightTicket key={row.night.id} night={row.night} avatarMap={avatarMap} />;
            const { game } = row;
            const table = rankTable(game);
            const winner = table[0] ?? null;
            const share = winnerShare(winner?.cashOut, game.totalPot);
            const sharePct = Math.round(share * 100);
            const story = sessionStory(table[0], table[1], share);
            const chips = potChipCount(game.totalPot, potScale);
            const unsettled = unsettledGameIds.has(game.id);
            const latest = game.id === games[0]?.id;
            const isSelected = game.id === selectId;
            // Deep-link target (?select=) gets a cyan ring + glow so it's
            // obvious which night the link pointed at.
            const cardHighlight = isSelected
              ? "border-[#22d3ee]/80 shadow-[0_0_30px_rgba(34,211,238,0.25)] ring-2 ring-[#22d3ee]/40 bg-[#22d3ee]/[0.04]"
              : latest
                ? "border-[#39FF14]/25 bg-[linear-gradient(135deg,rgba(57,255,20,0.09),rgba(57,255,20,0.015)_55%,rgba(0,0,0,0.2))] hover:border-[#39FF14]/50 hover:shadow-[0_0_22px_rgba(57,255,20,0.18)]"
                : "border-white/[0.06] bg-black/25 hover:border-[#39FF14]/30 hover:bg-white/[0.04] hover:shadow-[0_0_18px_rgba(57,255,20,0.12)]";
            const unsettledPill = unsettled && (
              <span className="inline-flex shrink-0 items-center gap-1 rounded-full border border-red-500/45 bg-red-500/15 px-1.5 py-px text-xs font-black uppercase text-red-400 shadow-[0_0_10px_rgba(239,68,68,0.25)]">
                <span className="h-1.5 w-1.5 rounded-full bg-red-400 shadow-[0_0_6px_rgba(248,113,113,0.9)]" aria-hidden="true" />
                Unsettled
              </span>
            );
            const storyPill = story && (
              <span className={`shrink-0 rounded-full border px-1.5 py-px text-xs font-black uppercase ${story.className}`}>
                {story.label}
              </span>
            );
            return (
              <Link
                key={game.id}
                id={`game-${game.id}`}
                href={`/games/history/${game.id}`}
                aria-label={
                  winner
                    ? `${game.date}: ${winner.name} won, cashing out ${formatCurrency(winner.cashOut)} from a ${formatCurrency(game.totalPot)} pot${unsettled ? " (unsettled)" : ""}`
                    : `${game.date}: no players recorded`
                }
                className={`group relative flex min-w-0 items-stretch overflow-hidden rounded-xl border transition-all duration-200 ${cardHighlight}`}
              >
                <TicketDateStub date={game.date} latest={latest} foot="year" className="w-[52px] max-[359px]:w-[44px] md:w-[60px]" />
                <TicketPerforation />

                <div className="min-w-0 flex-1 py-2.5 pl-3 pr-2 md:flex md:items-center md:gap-5 md:py-2 md:pl-4">
                  {/* Winner */}
                  {winner ? (
                    <div className="flex min-w-0 items-start gap-2.5 md:w-[230px] md:shrink-0 md:items-center lg:w-[260px]">
                      <div className="relative mt-0.5 shrink-0 md:mt-0">
                        <PlayerAvatar
                          festiveHat="gold"
                          name={winner.name}
                          avatarUrl={avatarMap[winner.name]}
                          size={36}
                          className="rounded-full border-2 border-yellow-400/50 shadow-[0_0_10px_rgba(250,204,21,0.2)]"
                        />
                        <OffSeason>
                          <Crown
                            size={13}
                            fill="currentColor"
                            className="absolute -top-1.5 -right-1 rotate-12 text-yellow-400 drop-shadow-[0_0_4px_rgba(250,204,21,0.7)]"
                          />
                        </OffSeason>
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex min-w-0 items-center gap-1.5">
                          <p className="truncate text-[13px] font-bold text-white/90 transition-colors group-hover:text-white">{winner.name}</p>
                          {/* Phones: one tag, and Unsettled (money owed) wins over the flavour tag. */}
                          <span className="ml-auto flex shrink-0 md:hidden">
                            {unsettledPill || <span className="max-[359px]:hidden">{storyPill}</span>}
                          </span>
                        </div>
                        <p className="flex items-baseline gap-2 leading-tight">
                          <span className="text-lg font-black tabular-nums text-white">{formatCurrency(winner.cashOut)}</span>
                          <span className={`whitespace-nowrap text-xs font-bold tabular-nums ${winner.net >= 0 ? "text-[#39FF14]" : "text-red-400"}`}>
                            {formatCurrency(winner.net, true)}
                            <span className="max-[359px]:hidden"> profit</span>
                          </span>
                        </p>
                      </div>
                    </div>
                  ) : (
                    <div className="flex items-center gap-2 py-1 md:w-[230px] md:shrink-0 lg:w-[260px]">
                      <span className="text-xs font-bold uppercase tracking-widest text-white/60">No players</span>
                      <span className="ml-auto md:hidden">{unsettledPill}</span>
                    </div>
                  )}

                  {/* Share of pot + session details */}
                  <div className="min-w-0 md:flex-1">
                    {winner && (
                      <div className="mt-2 flex items-center gap-2 md:mt-0">
                        <div className="h-1 flex-1 overflow-hidden rounded-full bg-white/[0.07]">
                          <div
                            className="h-full rounded-full bg-gradient-to-r from-[#39FF14]/70 to-[#39FF14] shadow-[0_0_6px_rgba(57,255,20,0.6)]"
                            style={{ width: `${sharePct}%` }}
                          />
                        </div>
                        <span className="shrink-0 text-xs font-bold tabular-nums text-white/60">{sharePct}% of pot</span>
                        <span className="hidden shrink-0 items-center gap-1.5 md:flex">
                          {storyPill}
                          {unsettledPill}
                        </span>
                      </div>
                    )}
                    <div className="mt-1.5 flex min-w-0 flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-white/60 md:flex-nowrap">
                      <span className="inline-flex shrink-0 items-center gap-1">
                        <Clock size={10} className="text-white/50" />
                        <span className="font-mono">{game.duration}</span>
                      </span>
                      <span className="shrink-0 rounded border border-cyan-400/20 bg-cyan-400/10 px-1 font-mono font-semibold text-cyan-300">
                        {game.blinds}
                      </span>
                      <span className="inline-flex shrink-0 items-center gap-0.5" title={`${table.length} players`}>
                        <Users size={10} className="text-white/50" />
                        {table.length}
                      </span>
                      {game.location && (
                        <span className="inline-flex min-w-0 max-w-full items-center gap-0.5" title={game.location}>
                          <MapPin size={10} className="shrink-0 text-white/50" />
                          <span className="truncate">{game.location}</span>
                        </span>
                      )}
                      {!winner && <span className="ml-auto hidden md:inline-flex">{unsettledPill}</span>}
                    </div>
                  </div>
                </div>

                {/* Pot gauge: chip stack against the all-time biggest pot (see
                    potScale). Desktop rows are short, so the figure sits beside
                    the stack there instead of under it. */}
                <PotGauge
                  id={`games-${game.id}`}
                  chips={chips}
                  potLabel={formatCurrency(game.totalPot).replace(/\.00$/, "")}
                  className="w-[54px] max-[359px]:w-[48px] pb-2.5 pr-2 pt-2 md:w-[104px] md:flex-row md:items-end md:justify-center md:gap-2.5 md:py-2.5"
                />

                <div className="hidden w-10 shrink-0 items-center justify-center border-l border-white/[0.05] text-white/50 transition-colors group-hover:text-[#39FF14] md:flex">
                  <ChevronRight size={18} className="transition-transform group-hover:translate-x-0.5" />
                </div>
              </Link>
            );
          })) : (
            <EmptyNote picture="search" title="No nights match that" className="my-6">Try a player&apos;s name, or a month.</EmptyNote>
          )}
        </div>
      </div>

      {startNewGameConfirmOpen && resumableLiveGameId && (
        <StartNewGameConfirm
          resumableId={resumableLiveGameId}
          onClose={() => setStartNewGameConfirmOpen(false)}
        />
      )}
    </main>
  );
}
