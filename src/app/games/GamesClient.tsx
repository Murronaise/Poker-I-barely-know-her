"use client";

// Every night as a box in the vault wall, a year at a time. Find looks through all the years at once.

import { useEffect, useMemo, useState } from "react";
import dynamic from "next/dynamic";
import Link, { useRouter } from "@/lib/groups/nav";
import { AnimatePresence } from "framer-motion";
import { Brass, Plus, Search, X } from "@/components/icons";
import PlayerAvatar from "@/components/PlayerAvatar";
import StartNewGameConfirm from "@/components/StartNewGameConfirm";
import KeepSpace from "@/components/home/KeepSpace";
import { SignedInUserProvider } from "@/components/home/SignedInUserContext";
import { useMyPlayerName } from "@/components/home/use-my-player-name";
import NightBoxes, { nightId, type Night } from "@/components/vault/NightBoxes";
import Row, { ROW, RowWords } from "@/components/vault/Row";
import { setGameStoreCache } from "@/lib/game-store";
import type { HistoricalGame } from "@/lib/historical-games";
import { computeLedger, settlementsByGame } from "@/lib/ledger";
import { formatMoney } from "@/lib/money";
import { aliasMapFromPairs, canonicalisePlayerName } from "@/lib/player-aliases";
import { nightsInOrder, pointsNightDate, type PointsNight } from "@/lib/points-night";
import { averageDuration, busiestWeekday, everyNight, firstYear } from "@/lib/session-habits";
import { useIsAdmin } from "@/lib/use-is-admin";
import { useLiveGameLink } from "@/lib/use-live-game-link";
import { useRemembered } from "@/lib/use-remembered";
import { findNights, nightKey, yearsOf } from "./find-nights";

const EditNightSheet = dynamic(() => import("@/components/EditNightSheet"));

type Props = {
  /** Effective games, newest first, from the server cache. */
  initialGames: HistoricalGame[];
  /** Newest first. */
  pointsNights: PointsNight[];
  avatarMap: Record<string, string>;
  /** Name merges as [alias, canonical] pairs, to add up your own year. */
  aliasPairs: [string, string][];
  /** [game_id, player_key] pairs ticked off as paid. */
  settlementPairs: [string, string, number | null][];
};

const LINK = "inline-flex min-h-11 items-center gap-2 text-[15px] font-semibold";
const short = (pounds: number) => formatMoney(pounds, { short: true });
const nightCount = (n: number) => `${n} night${n === 1 ? "" : "s"}`;

export default function GamesClient(props: Props) {
  return (
    <SignedInUserProvider>
      <Games {...props} />
    </SignedInUserProvider>
  );
}

function Games({ initialGames: games, pointsNights, avatarMap, aliasPairs, settlementPairs }: Props) {
  const router = useRouter();
  const isHost = useIsAdmin();
  const myName = useMyPlayerName();
  const live = useLiveGameLink();
  // The host's running game, if there is one: "New game" checks first.
  const runningId = live?.role === "host" ? live.gameId : null;
  const [addingOld, setAddingOld] = useState(false);
  const [confirmNew, setConfirmNew] = useState(false);

  const nights = useMemo(() => nightsInOrder(games, pointsNights), [games, pointsNights]);
  const years = useMemo(() => yearsOf(nights), [nights]);
  const [chosen, setChosen] = useRemembered<string | null>("games year", null);
  const year = chosen && years.includes(chosen) ? chosen : years[0];
  const [finding, setFinding] = useRemembered("games finding", false);
  const [words, setWords] = useRemembered("games words", "");
  const [onlyDue, setOnlyDue] = useRemembered("games due", false);
  const [picked, setPicked] = useState<string | null>(null);

  // Warm the browser-side games cache so other pages that still read it open instantly.
  useEffect(() => {
    setGameStoreCache(games);
  }, [games]);

  const unsettled = useMemo(() => {
    const ids = new Set<string>();
    computeLedger(games, settlementsByGame(settlementPairs)).forEach((entry) => entry.unsettled.forEach((u) => ids.add(u.gameId)));
    return ids;
  }, [games, settlementPairs]);

  // ?select= : a link to one night's box.
  useEffect(() => {
    const id = new URLSearchParams(window.location.search).get("select");
    const night = id ? nights.find((n) => nightId(n) === id) : undefined;
    if (!night) return;
    const show = setTimeout(() => {
      setFinding(false);
      setWords("");
      setOnlyDue(false);
      setChosen(nightKey(night).slice(0, 4));
      setPicked(id);
    }, 0);
    const go = setTimeout(() => document.getElementById(`game-${id}`)?.scrollIntoView({ behavior: "smooth", block: "center" }), 500);
    return () => {
      clearTimeout(show);
      clearTimeout(go);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once, for the link that opened the page
  }, []);

  const searching = finding && (words.trim() !== "" || onlyDue);
  const shown = useMemo(
    () => (searching ? findNights(nights, words, onlyDue ? unsettled : undefined) : nights.filter((n) => nightKey(n).slice(0, 4) === year)),
    [searching, nights, words, onlyDue, unsettled, year],
  );
  const pots = shown.reduce((sum, n) => sum + ("game" in n ? n.game.totalPot : 0), 0);

  const aliases = useMemo(() => aliasMapFromPairs(aliasPairs), [aliasPairs]);
  const me = myName ? canonicalisePlayerName(myName, aliases).toLowerCase() : null;
  const mine = useMemo(() => {
    const rows = shown.flatMap((n) => ("game" in n ? n.game.players.filter((p) => canonicalisePlayerName(p.name, aliases).toLowerCase() === me) : []));
    return me && rows.length ? rows.reduce((sum, p) => sum + p.cashOut - p.buyIn, 0) : null;
  }, [shown, aliases, me]);

  const regulars = useMemo(() => {
    const seats = new Map<string, number>();
    games.forEach((g) => g.players.forEach((p) => seats.set(p.name, (seats.get(p.name) ?? 0) + 1)));
    return [...seats].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).map(([name]) => name);
  }, [games]);

  const stopFinding = () => {
    setFinding(false);
    setWords("");
    setOnlyDue(false);
  };

  return (
    <main className="flex-1 flex flex-col md:min-h-0 md:overflow-y-auto bg-[#070909] text-white">
      <div className="mx-auto w-full max-w-[520px] pb-8">
        <header className="flex min-h-16 items-center gap-4 border-b border-white/[0.08] px-5">
          <h1 className="mr-auto text-[26px] font-bold leading-tight">Games</h1>
          {nights.length > 0 && (
            <button type="button" aria-expanded={finding} onClick={() => (finding ? stopFinding() : setFinding(true))} className={`${LINK} text-white`}>
              {finding ? <X size={20} aria-hidden="true" /> : <Search size={22} aria-hidden="true" />}
              {finding ? "Close" : "Find"}
            </button>
          )}
          {isHost &&
            (runningId ? (
              <button type="button" onClick={() => setConfirmNew(true)} className={`${LINK} text-[#7DFF62]`}>
                <Plus size={18} aria-hidden="true" />
                New game
              </button>
            ) : (
              // On a phone the bar at the top has this one.
              <Link href="/games/create" className={`${LINK} max-md:hidden text-[#7DFF62]`}>
                <Plus size={18} aria-hidden="true" />
                New game
              </Link>
            ))}
        </header>

        <KeepSpace id="games-live" className="px-5">
          {live && (
            <Row
              icon="games"
              title={live.role === "host" ? "Your game's running" : "Game on now"}
              detail={live.role === "host" ? "Pick up where you left off" : "Stacks, rebuys, busts and the clock, live"}
              end={live.role === "host" ? "Open table" : "Watch"}
              href={live.href}
            />
          )}
        </KeepSpace>

        {finding && (
          <div className="px-5 pt-4">
            <label className="block">
              <span className="text-[15px] font-semibold text-[#C9C4B8]">A date, a place or a name</span>
              <input
                type="search"
                autoFocus
                autoComplete="off"
                value={words}
                placeholder="Such as Dec 2026"
                onChange={(e) => setWords(e.target.value)}
                className="mt-1.5 h-12 w-full rounded-md border border-white/20 bg-[#0E1011] px-3.5 text-[17px] text-white placeholder:text-white/50 focus:border-[#7DFF62] focus:outline-none focus:ring-1 focus:ring-[#7DFF62]"
              />
            </label>
            <div role="group" aria-label="Who was there" className="-mx-5 mt-3 flex gap-1 overflow-x-auto px-4 [scrollbar-width:none]">
              {regulars.map((name) => {
                const on = words.trim().toLowerCase() === name.toLowerCase();
                return (
                  <button key={name} type="button" aria-pressed={on} onClick={() => setWords(on ? "" : name)} className="flex w-[68px] shrink-0 flex-col items-center gap-1 py-1">
                    <PlayerAvatar name={name} avatarUrl={avatarMap[name]} size={48} festiveHat="none" className={`rounded-full ${on ? "ring-[3px] ring-[#7DFF62]" : ""}`} />
                    <span className={`w-full truncate text-center text-[13px] font-semibold ${on ? "text-[#7DFF62] underline underline-offset-4" : "text-white"}`}>{name}</span>
                  </button>
                );
              })}
            </div>
            <label className="mt-2 flex min-h-14 items-center gap-3 border-y border-white/[0.08] py-2">
              <span className="flex-1">
                <span className="block text-[17px] font-bold leading-tight">Not settled yet</span>
                <span className="block text-[15px] text-[#C9C4B8]">Only nights with money still to pay</span>
              </span>
              <input type="checkbox" checked={onlyDue} onChange={(e) => setOnlyDue(e.target.checked)} className="size-6 accent-[#7DFF62]" />
            </label>
          </div>
        )}

        {years.length > 0 && !searching && (
          <div role="group" aria-label="Year" className="flex overflow-x-auto px-3.5 [scrollbar-width:none]">
            {years.map((y) => (
              <button
                key={y}
                type="button"
                aria-pressed={y === year}
                onClick={() => setChosen(y)}
                className={`min-h-12 min-w-[84px] flex-1 border-b-[3px] text-[17px] font-bold ${y === year ? "border-[#7DFF62] text-[#7DFF62]" : "border-transparent text-[#C9C4B8]"}`}
              >
                {y}
              </button>
            ))}
          </div>
        )}

        {nights.length > 0 && (
          <p aria-live="polite" className="flex min-h-12 flex-wrap items-center justify-between gap-x-4 px-5 py-2 text-[15px] font-medium text-[#C9C4B8]">
            <span>
              {shown.length === 0 ? "Nothing matches that" : `${nightCount(shown.length)}${searching ? " found" : ""}`}
              {pots > 0 && `, ${short(pots)} in the pots`}
            </span>
            {mine !== null && (
              <span>
                You{" "}
                <b className={`font-bold ${mine < -0.004 ? "text-[#FF6F61]" : mine > 0.004 ? "text-[#7DFF62]" : "text-white"}`}>{formatMoney(mine, { signed: true, short: true })}</b>
              </span>
            )}
            {searching && (
              <button type="button" onClick={stopFinding} className="-my-2 min-h-11 font-semibold text-[#7DFF62]">
                Clear search
              </button>
            )}
          </p>
        )}

        <NightBoxes nights={shown} unsettled={unsettled} newest={searching ? undefined : nights[0] && nightId(nights[0])} picked={picked} years={searching} />

        {nights.length === 0 && (
          <div className="px-5 py-8">
            <h2 className="text-[22px] font-bold leading-tight">No nights yet</h2>
            <p className="mt-1.5 text-[15px] text-[#C9C4B8]">Each night you play gets a box here, with who won and how much.</p>
          </div>
        )}
        {nights.length > 0 && shown.length === 0 && <p className="px-5 pb-4 text-[15px] text-[#C9C4B8]">Try a player&apos;s name, or a month.</p>}

        {nights.length > 0 && !searching && <SoFar games={games} nights={nights} pointsNights={pointsNights} />}

        <KeepSpace id="games-buttons" className="mt-6 px-5">
          {isHost && (
            <>
              <h2 className="flex min-h-11 items-center text-[19px] font-bold leading-tight">For the host</h2>
              <button type="button" onClick={() => setAddingOld(true)} className={ROW}>
                <Brass name="nights" size={27} />
                <RowWords title="Add an old night" detail="One you played before the app" />
              </button>
              <Row icon="flask" title="Test games" detail="Practise without changing anything real" href="/admin/test-games" />
            </>
          )}
        </KeepSpace>
      </div>

      <AnimatePresence>{addingOld && <EditNightSheet game={null} onClose={() => setAddingOld(false)} onSaved={() => router.refresh()} />}</AnimatePresence>
      {confirmNew && runningId && <StartNewGameConfirm resumableId={runningId} onClose={() => setConfirmNew(false)} />}
    </main>
  );
}

/** Every night together, whichever year is showing. */
function SoFar({ games, nights, pointsNights }: { games: HistoricalGame[]; nights: readonly Night[]; pointsNights: PointsNight[] }) {
  const all = everyNight(games, pointsNights.map(pointsNightDate));
  const since = firstYear(all);
  const pot = games.reduce((sum, g) => sum + g.totalPot, 0);
  const usual = busiestWeekday(all);
  const facts = [
    ["Game nights", String(nights.length), since ? `since ${since}` : ""],
    ["In the pots", short(pot), games.length ? `${formatMoney(pot / games.length)} a night` : "no money nights yet"],
    ["A night lasts", averageDuration(games) ?? "Not known", "on average"],
    ["Usual night", usual?.day ?? "Not known", usual ? `${usual.nights} of ${nightCount(all.length)}` : ""],
  ];
  return (
    <section aria-label="Every year together" className="mt-5 px-5">
      <h2 className="flex min-h-11 items-center text-[19px] font-bold leading-tight">Every year together</h2>
      <dl className="grid grid-cols-2 gap-x-5">
        {facts.map(([name, value, more]) => (
          <div key={name} className="border-b border-white/[0.08] py-2.5">
            <dt className="text-[15px] font-medium text-[#C9C4B8]">{name}</dt>
            <dd className="text-[22px] font-bold leading-tight text-white">
              {value}
              <span className="block text-[14.5px] font-medium leading-snug text-[#C9C4B8]">{more}</span>
            </dd>
          </div>
        ))}
      </dl>
    </section>
  );
}
