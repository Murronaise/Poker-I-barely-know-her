"use client";

import Link from "@/lib/groups/nav";
import { BadgeCheck, Brass, Search, X } from "@/components/icons";
import KeepSpace from "@/components/home/KeepSpace";
import { SignedInUserProvider } from "@/components/home/SignedInUserContext";
import { useMyPlayerName } from "@/components/home/use-my-player-name";
import { askToConfirm } from "@/components/ConfirmDialog";
import PlayerAvatar from "@/components/PlayerAvatar";
import RankMedal from "@/components/RankMedal";
import Sparkline from "@/components/Sparkline";
import { ROW } from "@/components/vault/Row";
import Seg from "@/components/vault/Seg";
import { FIELD, WORDS } from "@/components/vault/kit";
import { useEffect, useMemo, useRef, useState } from "react";
import { removeStoredPlayer } from "@/lib/local-store";
import { mergeAvatarMaps } from "@/lib/merge-avatars";
import { type HistoricalGame } from "@/lib/historical-games";
import { setGameStoreCache } from "@/lib/game-store";
import { aliasMapFromPairs, applyAliasesToGames, canonicalisePlayerName } from "@/lib/player-aliases";
import { isRegistered, profileSlug, type RegisteredPlayerMap } from "@/lib/registered-players";
import { formatCurrency, formatGameDate, ordinal } from "@/lib/format";
import { useIsMounted } from "@/lib/use-hydration";
import { useIsAdmin } from "@/lib/use-is-admin";
import PhotoWheel from "./PhotoWheel";
import { computeLocalPlayers, computeSeedPlayers, SORTS, type PlayerRow, type SortKey } from "./player-rows";

// The bottom menu only has room for Players, so these hang off it.
const MORE_PAGES = [
  { href: "/leaderboards", label: "Leaderboards", icon: "trophy" },
  { href: "/rivals", label: "Rivals", icon: "swords" },
  { href: "/stats", label: "Stats", icon: "chart" },
];

type Props = {
  /** Effective games, newest first, from the server cache. */
  games: HistoricalGame[];
  /** Admin name merges as [alias, canonical] pairs. */
  aliasPairs: [string, string][];
  avatarMap: Record<string, string>;
  /** Registered accounts' player names (user_directory), newest first. */
  registeredNames: string[];
};

// Who's logged in is asked once, and shared with everything below.
export default function PlayersClient(props: Props) {
  return (
    <SignedInUserProvider>
      <Players {...props} />
    </SignedInUserProvider>
  );
}

function Players({ games: rawGames, aliasPairs, avatarMap: serverAvatarMap, registeredNames }: Props) {
  // The roster and its stats use the games with name merges applied.
  const games = useMemo(
    () => applyAliasesToGames(rawGames, aliasMapFromPairs(aliasPairs)),
    [rawGames, aliasPairs],
  );
  // Players added only in this browser (localStorage) are read after mount so
  // the server render and the first client render match.
  const mounted = useIsMounted();
  const [removedLocal, setRemovedLocal] = useState<Set<string>>(new Set());
  const local = useMemo(
    () => (mounted ? computeLocalPlayers(computeSeedPlayers(games)) : { rows: [] as PlayerRow[], avatarMap: {} as Record<string, string> }),
    [mounted, games],
  );
  const extraPlayers = useMemo(() => local.rows.filter((p) => !removedLocal.has(p.name)), [local, removedLocal]);
  const avatarMap = useMemo(() => {
    const merged = mergeAvatarMaps(serverAvatarMap, local.avatarMap);
    for (const n of removedLocal) delete merged[n];
    return merged;
  }, [serverAvatarMap, local, removedLocal]);
  const [query, setQuery] = useState("");
  const [sortKey, setSortKey] = useState<SortKey>("name");
  const registered = useMemo<RegisteredPlayerMap>(() => {
    const m: RegisteredPlayerMap = new Map();
    for (const name of registeredNames) m.set(name.toLowerCase(), name);
    return m;
  }, [registeredNames]);
  // Only admins can add roster rows (RLS + /players/new layout enforce it);
  // players don't see the button at all.
  const isAdminUser = useIsAdmin();

  // Warm the browser-side games cache so other pages that still read it open instantly.
  // (names as written on the night; money screens read this cache)
  useEffect(() => {
    setGameStoreCache(rawGames);
  }, [rawGames]);


  const latestYear = useMemo(() => games.map((g) => formatGameDate(g.date).split(" ")[2] ?? "").sort().at(-1), [games]);
  const seedPlayers = useMemo(() => computeSeedPlayers(games), [games]);

  // Remove a locally-stored player (Test/Another etc). Only available for
  // rows with isLocal === true; seed players from historical games can't be
  // deleted from the UI.
  const handleRemoveLocalPlayer = async (name: string) => {
    const sure = await askToConfirm({
      title: `Remove ${name}?`,
      body: "They were only ever added here, so they and their picture go for good.",
      confirmLabel: "Remove",
      tone: "danger",
    });
    if (!sure) return;
    removeStoredPlayer(name);
    setRemovedLocal((prev) => new Set(prev).add(name));
  };

  // Synthesize a row for any signed-up account whose player_name isn't already
  // covered by historical games or the local roster. Without this, a brand-new
  // signup is invisible on /players until they actually play a session.
  const registeredOnly = useMemo<PlayerRow[]>(() => {
    const known = new Set<string>([
      ...seedPlayers.map((p) => p.name.toLowerCase()),
      ...extraPlayers.map((p) => p.name.toLowerCase()),
    ]);
    return [...registered.entries()]
      .filter(([lower]) => !known.has(lower))
      .map(([, displayName]) => ({
        name: displayName,
        profit: 0,
        winRate: 0,
        sessions: 0,
        best: 0,
        lastPlayed: "Never",
        trend: [0, 0, 0, 0, 0, 0],
      }));
  }, [registered, extraPlayers, seedPlayers]);

  const allPlayers = useMemo(() => {
    const seedNames = new Set(seedPlayers.map((p) => p.name.toLowerCase()));
    const localRows = extraPlayers.filter((p) => !seedNames.has(p.name.toLowerCase()));
    return [...seedPlayers, ...localRows, ...registeredOnly];
  }, [seedPlayers, extraPlayers, registeredOnly]);

  const sortedPlayers = useMemo(
    () =>
      [...allPlayers].sort((a, b) => {
        switch (sortKey) {
          case "profit":
            return b.profit - a.profit;
          case "winRate":
            return b.winRate - a.winRate;
          case "sessions":
            return b.sessions - a.sessions;
          case "name":
            return a.name.localeCompare(b.name);
        }
      }),
    [allPlayers, sortKey],
  );
  const visiblePlayers = useMemo(
    () => sortedPlayers.filter((p) => p.name.toLowerCase().includes(query.trim().toLowerCase())),
    [sortedPlayers, query],
  );
  const myName = useMyPlayerName();
  const me = myName ? canonicalisePlayerName(myName, aliasMapFromPairs(aliasPairs)) : null;
  const find = useRef<HTMLInputElement>(null);

  return (
    <main className="flex-1 flex flex-col md:min-h-0 md:overflow-y-auto bg-[#070909] text-white">
      <div className="mx-auto w-full max-w-[520px] pb-8">
        <div className="flex min-h-12 flex-wrap items-center justify-between gap-x-4 px-5 pt-1">
          <h1 className="text-[26px] font-bold leading-tight">Players</h1>
          <div className="flex items-center gap-4 max-[359px]:gap-3 max-[359px]:[&_img]:hidden">
            <button type="button" className={WORDS} onClick={() => find.current?.focus()}>
              <Brass name="search" size={20} />
              Find
            </button>
            <KeepSpace id="add-player">
              {isAdminUser && (
                <Link href="/players/new" className={WORDS}>
                  <Brass name="guest" size={20} />
                  Add a player
                </Link>
              )}
            </KeepSpace>
          </div>
        </div>

        {sortedPlayers.length > 0 && <PhotoWheel players={sortedPlayers} photos={avatarMap} me={me} nights={games.length} sort={sortKey} onSort={setSortKey} />}

        <nav aria-label="More about the players" className="mx-5 mt-5 grid grid-cols-3 border-y border-white/[0.08] py-2">
          {MORE_PAGES.map((p) => (
            <Link key={p.href} href={p.href} className="flex min-h-[66px] flex-col items-center justify-center gap-1 text-[14.5px] font-semibold text-white transition-colors hover:text-[#7DFF62]">
              <Brass name={p.icon} size={28} />
              {p.label}
            </Link>
          ))}
        </nav>

        <section aria-label="All players" className="mt-6 px-5">
          <h2 className="text-[19px] font-bold">
            All players <span className="font-semibold text-[#C9C4B8]">{visiblePlayers.length}</span>
          </h2>
          <label className="relative mt-3 block">
            <span className="sr-only">Find a player</span>
            <Search size={20} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input ref={find} type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Find a player" className={`${FIELD} pl-12 scroll-mt-28`} />
          </label>
          <Seg label="Put them in order of" options={SORTS} value={sortKey} onChange={setSortKey} className="mt-3" />

          {visiblePlayers.length === 0 ? (
            <p className="py-10 text-center text-[17px] text-[#C9C4B8]">
              {query ? <>No players match &ldquo;{query}&rdquo;</> : "Nobody yet. Players show up here once they've joined or played."}
            </p>
          ) : (
            <ul className="mt-2">
              {visiblePlayers.map((player) => {
                // The three biggest earners of all time wear a medal, whatever the order or search.
                const earnerRank = player.profit > 0 ? allPlayers.filter((p) => p.profit > player.profit).length + 1 : 0;
                const [lastDay, lastMonth, lastYear] = formatGameDate(player.lastPlayed).split(" ");
                const last = lastYear === latestYear ? `${lastDay} ${lastMonth}` : `${lastMonth} ${lastYear}`;
                const fresh = player.sessions === 0;
                return (
                  <li key={player.name} className="flex items-center border-b border-white/[0.08]">
                    <Link href={`/profile/${profileSlug(player.name)}`} className={`${ROW} min-w-0 border-0`}>
                      <span className="relative shrink-0">
                        <PlayerAvatar name={player.name} avatarUrl={avatarMap[player.name] ?? player.avatarUrl} size={48} className="rounded-full" />
                        {earnerRank > 0 && earnerRank < 4 && (
                          <span className="absolute -bottom-1 -right-1.5 rounded-full ring-2 ring-[#070909]" role="img" aria-label={`${earnerRank === 1 ? "Top" : ordinal(earnerRank)} earner`}>
                            <RankMedal rank={earnerRank} size={21} />
                          </span>
                        )}
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="flex items-center gap-1.5 text-[17px] font-bold leading-tight">
                          <span className="min-w-0 break-words">{player.name}</span>
                          {isRegistered(registered, player.name) && <BadgeCheck size={16} className="shrink-0 text-[#7DFF62]" aria-label="Has a login" />}
                        </span>
                        <span className="mt-0.5 block text-[14.5px] leading-snug text-[#C9C4B8]">
                          {fresh ? (
                            "Not played yet"
                          ) : (
                            <>
                              <span className="whitespace-nowrap">
                                {player.sessions} {player.sessions === 1 ? "night" : "nights"}, {player.winRate}% won
                              </span>
                              <span className="block">Last on {last}</span>
                            </>
                          )}
                        </span>
                      </span>
                      <span className="flex shrink-0 flex-col items-end gap-1.5">
                        <span className={`text-[19px] font-bold leading-none ${fresh ? "text-[#C9C4B8]" : player.profit >= 0 ? "text-[#7DFF62]" : "text-[#FF6F61]"}`}>{formatCurrency(player.profit, true)}</span>
                        <Sparkline data={player.trend} positive={player.profit >= 0} width={64} height={18} />
                      </span>
                    </Link>
                    {player.isLocal && (
                      <button type="button" aria-label={`Remove ${player.name}`} onClick={() => void handleRemoveLocalPlayer(player.name)} className="grid size-11 shrink-0 place-items-center text-[#C9C4B8] hover:text-red-400">
                        <X size={18} aria-hidden="true" />
                      </button>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      </div>
    </main>
  );
}
