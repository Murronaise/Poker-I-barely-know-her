"use client";

// Every night the group has played, added up. The games come with the page from
// the shared server cache, so the numbers are in the HTML and the phone makes no
// database calls for them.

import { useEffect, useMemo, useState } from "react";
import Link from "@/lib/groups/nav";
import { ChevronRight } from "@/components/icons";
import BackLink from "@/components/BackLink";
import PlayerAvatar from "@/components/PlayerAvatar";
import Facts from "@/components/vault/Facts";
import { Heading, ROW, RowWords } from "@/components/vault/Row";
import Seg from "@/components/vault/Seg";
import { formatCurrency, formatGameDate, parseDurationMinutes, parseGameDate } from "@/lib/format";
import { compareGamesNewestFirst, setGameStoreCache } from "@/lib/game-store";
import { rankTable, withGuests } from "@/lib/guests";
import { type HistoricalGame } from "@/lib/historical-games";
import { aliasMapFromPairs, applyAliasesToGames } from "@/lib/player-aliases";
import { profileSlug } from "@/lib/registered-players";
import { averageDuration } from "@/lib/session-habits";
import { gamesIn, spansOf, type Span } from "@/lib/spans";
import NightStacks, { type ShelfNight } from "./NightStacks";

export default function StatsClient({
  initialGames,
  aliasPairs,
  avatarMap,
  today,
}: {
  initialGames: HistoricalGame[];
  /** Admin name merges as [alias, canonical] pairs. */
  aliasPairs: [string, string][];
  avatarMap: Record<string, string>;
  /** When the page was made, so "3 months" means the same there and here. */
  today: number;
}) {
  // Stats use the games with name merges applied; the cache below keeps the
  // names as written on the night because money screens read it.
  const gamesList = useMemo(
    () => applyAliasesToGames(initialGames, aliasMapFromPairs(aliasPairs)),
    [initialGames, aliasPairs],
  );

  // Warm the browser-side games cache so pages that still read it open
  // instantly.
  useEffect(() => {
    setGameStoreCache(initialGames);
  }, [initialGames]);

  const [span, setSpan] = useState<Span>("all");
  const spans = useMemo(() => spansOf(gamesList, new Date(today)), [gamesList, today]);

  // Oldest → newest by real date. (Sorting by id was wrong: DB ids are
  // random, which put "30 May 2026" before Dec 2020.)
  const games = useMemo(
    () => [...gamesIn(gamesList, span, new Date(today))].sort(compareGamesNewestFirst).reverse(),
    [gamesList, span, today],
  );
  const sessionCount = games.length;
  const totalVolume = useMemo(() => games.reduce((sum, g) => sum + g.totalPot, 0), [games]);
  const totalBuyIns = useMemo(() => games.reduce(
    (sum, g) => sum + g.players.reduce((s, p) => s + p.buyIn, 0),
    0,
  ), [games]);
  const totalFood = useMemo(() => games.reduce(
    (sum, g) => sum + g.players.reduce((s, p) => s + p.food, 0),
    0,
  ), [games]);
  const avgPot = sessionCount > 0 ? totalVolume / sessionCount : 0;
  const avgPlayers = sessionCount > 0 ? games.reduce((sum, g) => sum + g.players.length, 0) / sessionCount : 0;
  const usualNight = useMemo(() => averageDuration(games), [games]);

  const biggestGame = useMemo(() => games.reduce(
    (best, g) => (g.totalPot > (best?.totalPot ?? 0) ? g : best),
    games[0] || null,
  ), [games]);
  
  const smallestGame = useMemo(() => games.reduce(
    (worst, g) => (g.totalPot < (worst?.totalPot ?? Infinity) ? g : worst),
    games[0] || null,
  ), [games]);

  const longestGame = useMemo(() => {
    let best: HistoricalGame | null = null;
    let bestMins = -1;
    for (const g of games) {
      const mins = parseDurationMinutes(g.duration);
      if (mins !== null && mins > bestMins) {
        best = g;
        bestMins = mins;
      }
    }
    return best ? { game: best, minutes: bestMins } : null;
  }, [games]);

  // The most people round one table, guests and all.
  const biggestTable = useMemo(
    () => games.reduce((best, g) => (withGuests(g).players.length > withGuests(best).players.length ? g : best), games[0]),
    [games],
  );

  const biggestSingleWin = useMemo(() => {
    let bestPlayer: string | null = null;
    let bestGame: HistoricalGame | null = null;
    let bestNet = -Infinity;
    for (const g of games) {
      for (const p of g.players) {
        const net = p.cashOut - p.buyIn;
        if (net > bestNet) {
          bestNet = net;
          bestPlayer = p.name;
          bestGame = g;
        }
      }
    }
    return bestGame && bestPlayer ? { game: bestGame, player: bestPlayer, net: bestNet } : null;
  }, [games]);

  const playerVolume = useMemo(() => {
    const playerVolumeMap: Record<string, number> = {};
    games.forEach((g) =>
      g.players.forEach((p) => {
        playerVolumeMap[p.name] = (playerVolumeMap[p.name] ?? 0) + p.buyIn;
      }),
    );
    return Object.entries(playerVolumeMap)
      .map(([name, buyIn]) => ({ name, buyIn }))
      .sort((a, b) => b.buyIn - a.buyIn);
  }, [games]);

  const shelf = useMemo<ShelfNight[]>(
    () =>
      games.map((g) => {
        const table = rankTable(g);
        return {
          id: g.id,
          date: g.date,
          pot: g.totalPot,
          played: table.length,
          minutes: parseDurationMinutes(g.duration),
          winner: table[0]?.name ?? "",
          won: Math.max(0, table[0]?.net ?? 0),
        };
      }),
    [games],
  );

  // Which days of the week, and whose place, most often first.
  const habits = useMemo(() => {
    const count = new Map<string, number>();
    for (const g of games) {
      const on = parseGameDate(g.date);
      const day = on && new Date(Date.UTC(on.year, on.month - 1, on.day)).toLocaleDateString("en-GB", { weekday: "long", timeZone: "UTC" });
      for (const what of [day && `${day}s`, g.location?.trim() && `At ${g.location.trim()}`]) if (what) count.set(what, (count.get(what) ?? 0) + 1);
    }
    return [...count].sort((a, b) => Number(a[0].startsWith("At ")) - Number(b[0].startsWith("At ")) || b[1] - a[1]);
  }, [games]);

  // The map's keys are stored names, which don't always match a game's capitals.
  const photos = useMemo(() => new Map(Object.entries(avatarMap).map(([n, url]) => [n.toLowerCase(), url])), [avatarMap]);
  const photoOf = (name: string) => photos.get(name.toLowerCase());

  const record = (title: string, game: HistoricalGame, value: string, detail: string, who = rankTable(game)[0]?.name ?? "") => (
    <Link key={title} href={`/games/history/${game.id}`} className={ROW}>
      <PlayerAvatar name={who} avatarUrl={photoOf(who)} size={46} className="rounded-full" />
      <RowWords title={title} detail={detail} />
      <span className="shrink-0 whitespace-nowrap text-[17px] font-bold">{value}</span>
      <ChevronRight size={16} aria-hidden="true" className="-ml-2 shrink-0 text-[#C9C4B8]" />
    </Link>
  );
  const on = (g: HistoricalGame) => formatGameDate(g.date);
  const table = (g: HistoricalGame) => `${withGuests(g).players.length} players`;

  return (
    <main className="flex-1 bg-[#070909] text-white md:min-h-0 md:overflow-y-auto">
      <div className="mx-auto w-full max-w-[520px] pb-8">
        <div className="px-5 pt-1">
          <BackLink fallbackHref="/" fallbackLabel="Home" />
          <h1 className="text-[26px] font-bold leading-tight">Stats</h1>
          <p className="mb-3 mt-0.5 text-[15px] text-[#C9C4B8] text-balance">
            How much money has changed hands over {sessionCount} night{sessionCount === 1 ? "" : "s"}.
          </p>
        </div>

        <NightStacks key={span} nights={shelf} photoOf={photoOf} />

        <div className="px-5">
          {spans.length > 0 && <Seg label="Which nights" options={spans} value={span} onChange={setSpan} className="mt-4" />}

          <section aria-label="Altogether" className="mt-6">
            <Heading more={{ href: "/games", label: "All nights" }}>Altogether</Heading>
            <Facts
              facts={[
                { name: "Game nights", value: sessionCount },
                { name: "All pots", value: formatCurrency(totalVolume) },
                { name: "Average pot", value: formatCurrency(avgPot) },
                { name: "Seats filled", value: avgPlayers.toFixed(1), note: "On average" },
                { name: "Food bill", value: formatCurrency(totalFood), note: `${formatCurrency(totalFood / sessionCount)} a night` },
                ...(usualNight ? [{ name: "Usual night", value: usualNight, note: "On average" }] : []),
              ]}
            />
          </section>

          <section aria-label="Record nights" className="mt-7">
            <Heading>Record nights</Heading>
            {biggestSingleWin && biggestSingleWin.net > 0 && record("Best night", biggestSingleWin.game, formatCurrency(biggestSingleWin.net, true), `${biggestSingleWin.player}, ${on(biggestSingleWin.game)}`, biggestSingleWin.player)}
            {longestGame && record("Longest night", longestGame.game, longestGame.game.duration, on(longestGame.game))}
            {record("Biggest pot", biggestGame, formatCurrency(biggestGame.totalPot), `${on(biggestGame)}, ${table(biggestGame)}`)}
            {record("Smallest pot", smallestGame, formatCurrency(smallestGame.totalPot), `${on(smallestGame)}, ${table(smallestGame)}`)}
            {record("Biggest table", biggestTable, table(biggestTable), on(biggestTable))}
          </section>

          <section aria-label="Who's put the most in" className="mt-7">
            <Heading>Who&apos;s put the most in</Heading>
            <p className="text-[14.5px] text-[#C9C4B8]">Every buy-in and rebuy, added up, and their share of it all.</p>
            <ol>
              {playerVolume.map((p, i) => {
                const pct = totalBuyIns > 0 ? Math.round((p.buyIn / totalBuyIns) * 100) : 0;
                return (
                  <li key={p.name}>
                    <Link href={`/profile/${profileSlug(p.name)}`} className={ROW}>
                      <span className="w-5 shrink-0 text-center text-[17px] font-bold text-[#C9C4B8]">{i + 1}</span>
                      <PlayerAvatar name={p.name} avatarUrl={photoOf(p.name)} size={40} className="rounded-full" />
                      <span className="min-w-0 flex-1">
                        <span className="flex flex-wrap items-baseline justify-between gap-x-3">
                          <span className="min-w-0 break-words text-[17px] font-bold leading-tight">{p.name}</span>
                          <span className="shrink-0 text-[17px] font-bold">{formatCurrency(p.buyIn)}</span>
                        </span>
                        {i === 0 && <span className="block text-[14.5px] font-semibold text-[#E8C98F]">High roller</span>}
                        <Share of={pct} />
                      </span>
                    </Link>
                  </li>
                );
              })}
            </ol>
            <p className="flex min-h-12 items-center justify-between text-[17px] font-bold">
              <span>Total bought in</span>
              <span>{formatCurrency(totalBuyIns)}</span>
            </p>
          </section>

          {habits.length > 0 && (
            <section aria-label="When and where" className="mt-7">
              <Heading>When and where</Heading>
              {habits.map(([what, n]) => (
                <div key={what} className="border-b border-white/[0.08] py-2.5">
                  <p className="flex items-baseline justify-between gap-3 text-[17px] font-bold">
                    <span className="min-w-0 break-words">{what}</span>
                    <span className="shrink-0 text-[14.5px] font-semibold text-[#C9C4B8]">
                      {n} {n === 1 ? "night" : "nights"}
                    </span>
                  </p>
                  <Share of={Math.round((n / sessionCount) * 100)} />
                </div>
              ))}
            </section>
          )}
        </div>
      </div>
    </main>
  );
}

/** A part of the whole, as a bar and a number. */
function Share({ of: pct }: { of: number }) {
  return (
    <span className="mt-1 flex items-center gap-3">
      <span aria-hidden="true" className="h-1.5 flex-1 overflow-hidden rounded-full bg-white/15">
        <i className="block h-full rounded-full bg-[#7DFF62]" style={{ width: `${Math.min(100, Math.max(3, pct))}%` }} />
      </span>
      <span className="w-10 shrink-0 text-right text-[14.5px] font-semibold text-[#C9C4B8]">{pct}%</span>
    </span>
  );
}
