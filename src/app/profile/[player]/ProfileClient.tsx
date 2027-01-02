"use client";

// The player profile. Shared data (games, this player's avatar, who owns the
// account, settlement ticks) arrives as props from the server page, so the
// numbers are in the HTML. Only the personal checks (who is signed in, are
// they the owner / an admin) run in the browser.

import { useEffect, useMemo, useState } from "react";
import Link from "@/lib/groups/nav";
import { BadgeCheck, Brass, CalendarCheck, ChevronRight, Flame, X } from "@/components/icons";
import PlayerTaglineEditor from "@/components/PlayerTaglineEditor";
import AvatarCropper from "@/components/AvatarCropper";
import { type HistoricalGame } from "@/lib/historical-games";
import { setGameStoreCache } from "@/lib/game-store";
import { attendanceStreak } from "@/lib/streaks";
import { aliasMapFromPairs, applyAliasesToGames } from "@/lib/player-aliases";
import { settlementsByGame } from "@/lib/ledger";
import { useIsMounted } from "@/lib/use-hydration";
import { toast } from "sonner";
import PlayerOutstandingBalance from "@/components/PlayerOutstandingBalance";
import AchievementsGrid from "@/components/AchievementsGrid";
import { computeLeaderboardCategories } from "@/lib/leaderboard-data";
import BackLink from "@/components/BackLink";
import WelcomeCard from "@/components/WelcomeCard";
import { InviteButton } from "@/components/invite/SendInvite";
import ProfileRivals from "@/components/ProfileRivals";
import Facts from "@/components/vault/Facts";
import PlayerCard from "@/components/vault/PlayerCard";
import Row, { Heading, ROW, RowWords } from "@/components/vault/Row";
import Seg from "@/components/vault/Seg";
import { GO, PLAIN, SHEET, VEIL, WORDS } from "@/components/vault/kit";
import { compareNets, rivalsHref } from "@/lib/rivalries";
import { formatGameDate, ordinal } from "@/lib/format";
import { formatMoney } from "@/lib/money";
import { gamesIn, spansOf, type Span } from "@/lib/spans";
import TrophyCabinet from "@/components/TrophyCabinet";
import { playerTrophies } from "@/lib/seasons";
import { useViewerPermissions } from "./_profile/useViewerPermissions";
import { useAvatarUpload } from "./_profile/useAvatarUpload";
import NotPlayedYet from "./_profile/NotPlayedYet";
import PointsRecordCard from "./_profile/PointsRecordCard";
import HeadToHeadList from "./_profile/HeadToHeadList";
import NightChart from "./_profile/NightChart";
import { addUp, runsOf, type PlayerNight } from "./_profile/summary";
import type { PointsRecord } from "@/lib/points-night";

/** How many past nights show before "Show all". */
const RECENT = 5;
const signed = (n: number) => formatMoney(n, { signed: true });
const short = (n: number) => formatMoney(n, { short: true });
const tone = (n: number) => (n > 0 ? ("up" as const) : n < 0 ? ("down" as const) : undefined);
const inARow = (n: number) => (n ? `${n} in a row` : "None");

type Props = {
  /** Display name derived from the URL slug. */
  playerName: string;
  /** Effective games, newest first, from the server cache. */
  initialGames: HistoricalGame[];
  /** Admin name merges as [alias, canonical] pairs. */
  aliasPairs: [string, string][];
  /** This player's avatar from the database, if they have one. */
  initialAvatarUrl: string | null;
  /** players.name -> avatar_url for every player with a picture, for
   *  rendering OTHER players' avatars (e.g. the Rivals card). */
  avatarMap: Record<string, string>;
  /** user_id of the account that owns this player name, if any. */
  ownerUserId: string | null;
  /** [game_id, player_key] pairs ticked off as paid. */
  settlementPairs: [string, string, number | null][];
  /** When the server rendered this (ISO), so the first client render matches. */
  renderedAt: string;
  /** This player's tagline, if they have one. */
  initialTagline: string | null;
  /** False until the tagline migration is applied: the editor stays hidden. */
  taglinesAvailable: boolean;
  /** Their points nights, or null if they've not played one. */
  points: PointsRecord | null;
};

export default function ProfileClient({
  playerName,
  initialGames,
  aliasPairs,
  initialAvatarUrl,
  avatarMap,
  ownerUserId,
  settlementPairs,
  renderedAt,
  initialTagline,
  taglinesAvailable,
  points,
}: Props) {
  const isMounted = useIsMounted();
  // Starts from the server's tagline; the editor updates it after a save.
  const [tagline, setTagline] = useState<string | null>(initialTagline);
  const [span, setSpan] = useState<Span>("all");
  const [allNights, setAllNights] = useState(false);

  const rawGames = initialGames;

  // Warm the browser-side games cache (names as written on the night, since
  // money screens read it) so other pages open instantly.
  useEffect(() => {
    setGameStoreCache(rawGames);
  }, [rawGames]);

  // The profile's numbers use the games with name merges applied.
  const games = useMemo(
    () => applyAliasesToGames(rawGames, aliasMapFromPairs(aliasPairs)),
    [rawGames, aliasPairs],
  );

  const settlements = useMemo(() => settlementsByGame(settlementPairs), [settlementPairs]);

  // Verified = a registered user owns this player_name. `canEdit` gates the
  // photo and tagline so nobody can change someone else's (only the owner of
  // the linked account or an admin). `iAmAdmin` separately gates host-only rows.
  const isVerified = Boolean(ownerUserId);
  const { isMine, canEdit, iAmAdmin } = useViewerPermissions(ownerUserId);

  const {
    avatarUrl,
    isUploading,
    cropSrc,
    cropView,
    setCropView,
    cropReady,
    setCropReady,
    posBump,
    fileInputRef,
    openCropper,
    closeCropper,
    handleFileChange,
    handleCropSave,
  } = useAvatarUpload({ playerName, initialAvatarUrl, isMounted });

  // "Change photo" on Me comes here with ?photo, so it opens at the photo.
  useEffect(() => {
    if (canEdit && new URLSearchParams(window.location.search).has("photo")) document.getElementById("their-card")?.scrollIntoView({ block: "center" });
  }, [canEdit]);

  // Seasons (quarters/years) this player has won. Only finished seasons
  // count; the cabinet hides itself when empty.
  // Same clock as the server until mounted, then the real time.
  const now = useMemo(() => (isMounted ? new Date() : new Date(renderedAt)), [isMounted, renderedAt]);
  const trophies = useMemo(
    () => playerTrophies(games, playerName, now),
    [games, playerName, now],
  );

  // The nights they played. `net` here is the *poker* net (cash-out minus
  // buy-in). Food is settled separately and never folded into "net".
  const theirGames = useMemo(() => games.filter((g) => g.players.some((p) => p.name.toLowerCase() === playerName.toLowerCase())), [games, playerName]);
  const playerSessions = useMemo<PlayerNight[]>(
    () =>
      theirGames.map((g) => {
        const me = g.players.find((p) => p.name.toLowerCase() === playerName.toLowerCase())!;
        const net = me.cashOut - me.buyIn;
        return {
          id: g.id,
          date: g.date,
          buyIn: me.buyIn,
          cashOut: me.cashOut,
          food: me.food,
          net,
          place: g.players.filter((p) => compareNets(p.cashOut - p.buyIn, net) > 0).length + 1,
          of: g.players.length,
        };
      }),
    [theirGames, playerName],
  );
  const everything = useMemo(() => addUp(playerSessions), [playerSessions]);

  // Which nights the figures below the card are for.
  const spans = useMemo(() => spansOf(theirGames, now), [theirGames, now]);
  const shownGames = useMemo(() => gamesIn(games, span, now), [games, span, now]);
  const nights = useMemo(() => {
    const ids = new Set(shownGames.map((g) => g.id));
    return playerSessions.filter((s) => ids.has(s.id));
  }, [shownGames, playerSessions]);
  const sums = useMemo(() => addUp(nights), [nights]);
  const runs = useMemo(() => runsOf(nights), [nights]);

  const notPlayed = playerSessions.length === 0;
  const showWelcome = isMine && notPlayed;

  // Where they sit on the Rich List.
  const richList = useMemo(() => computeLeaderboardCategories(shownGames)["overall-leader"]?.rows ?? [], [shownGames]);
  const rank = richList.find((r) => r.player.toLowerCase() === playerName.toLowerCase())?.rank ?? null;

  // Only worth saying from two wins in a row, or when they've turned up every time for a while.
  const streak = useMemo(() => runsOf(playerSessions), [playerSessions]);
  const showWinStreak = streak.winning && streak.now >= 2;
  const attendance = useMemo(() => attendanceStreak(games, playerName), [games, playerName]);

  // H2H comparison must use the *same* net definition on both sides — the
  // player's `session.net` is `cashOut - buyIn` (food is settled separately
  // by the food-payer), so the opponent's net needs to drop the food term too.
  // Otherwise an opponent who paid for food looks worse than they really were
  // and the W/L tally is biased.
  const h2hEntries = useMemo(() => {
    const h2h: Record<string, { wins: number; losses: number; draws: number; netVs: number }> = {};
    playerSessions.forEach((session) => {
      const fullGame = games.find((g) => g.id === session.id);
      if (!fullGame) return;
      fullGame.players
        .filter((p) => p.name.toLowerCase() !== playerName.toLowerCase())
        .forEach((opp) => {
          const oppNet = opp.cashOut - opp.buyIn;
          if (!h2h[opp.name]) h2h[opp.name] = { wins: 0, losses: 0, draws: 0, netVs: 0 };
          const outcome = compareNets(session.net, oppNet);
          if (outcome > 0) h2h[opp.name].wins++;
          else if (outcome < 0) h2h[opp.name].losses++;
          else h2h[opp.name].draws++;
          h2h[opp.name].netVs += session.net - oppNet;
        });
    });
    return Object.entries(h2h)
      .sort((a, b) => (b[1].wins + b[1].losses) - (a[1].wins + a[1].losses))
      .slice(0, 5);
  }, [playerSessions, games, playerName]);

  // The map's keys are stored names, which don't always match a game's capitals.
  const photoOf = (name: string) => {
    const key = Object.keys(avatarMap).find((n) => n.toLowerCase() === name.toLowerCase());
    return key ? avatarMap[key] : undefined;
  };

  const figure = signed(sums.totalNet);
  const first = playerSessions[playerSessions.length - 1];
  const latest = playerSessions[0];
  const nightLink = (s: PlayerNight | null, show: boolean) => (s && show ? { href: `/games/history/${s.id}`, note: formatGameDate(s.date) } : {});

  return (
    <main className="flex-1 md:min-h-0 md:overflow-y-auto bg-[#070909] text-white">
      <h1 className="sr-only">{playerName}</h1>
      <div className="relative mx-auto w-full max-w-[520px] pb-8">
        <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-0 h-[560px] bg-[url(/vault/wall.webp)] bg-cover bg-top brightness-[0.7] [mask-image:linear-gradient(#000_60%,transparent)]" />
        <div className="relative">
          <div className="flex min-h-12 items-center justify-between gap-3 px-5 pt-1">
            <BackLink fallbackHref="/players" fallbackLabel="Players" />
            {canEdit && (
              <a href="#their-card" className={WORDS}>
                <Brass name="fix" size={20} />
                Edit
              </a>
            )}
          </div>

          <PlayerCard
            key={posBump}
            name={playerName}
            avatarUrl={avatarUrl}
            line={tagline}
            corner={
              <span className="shrink-0 text-right leading-none">
                <span className="block text-[13px] font-semibold text-[#C9C4B8]">{notPlayed ? "New" : "All time"}</span>
                {!notPlayed && <span className={`mt-1 block text-[19px] font-bold ${everything.totalNet >= 0 ? "text-[#7DFF62]" : "text-[#FF6F61]"}`}>{signed(everything.totalNet)}</span>}
              </span>
            }
            back={
              notPlayed ? undefined : (
                <dl>
                  {(
                    [
                      ["All time", signed(everything.totalNet), everything.totalNet],
                      ["Nights", String(playerSessions.length), 0],
                      ["Won", String(everything.winsCount), 0],
                      ["Win rate", `${everything.winRatePct}%`, 0],
                      ["Best night", everything.biggestWin > 0 ? signed(everything.biggestWin) : "None yet", everything.biggestWin],
                      ["Food bill", formatMoney(everything.totalFoodSpend), 0],
                    ] as const
                  ).map(([name, value, n]) => (
                    <div key={name}>
                      <dt>{name}</dt>
                      <dd className={n > 0 ? "text-[#7DFF62]" : n < 0 ? "text-[#FF6F61]" : undefined}>{value}</dd>
                    </div>
                  ))}
                </dl>
              )
            }
          />
          {!notPlayed && <p className="mt-1 text-center text-[14.5px] text-[#C9C4B8]">Drag to tilt it. Tap to turn it over.</p>}
          {(isVerified || isMine) && (
            <p className="mt-1 flex items-center justify-center gap-1.5 text-[14.5px] font-semibold">
              {isVerified && (
                <>
                  <BadgeCheck size={16} className="text-[#7DFF62]" aria-hidden="true" />
                  Verified
                </>
              )}
              {isMine && <span className="text-[#E8C98F]">{isVerified && ", "}this is you</span>}
            </p>
          )}

          {showWelcome && (
            <div className="mt-5 px-5">
              <WelcomeCard playerName={playerName} rsvpHref="/account#next-game" />
            </div>
          )}
          {notPlayed && !isMine && <NotPlayedYet name={playerName} played={points !== null} />}

          {/* Shows nothing unless they've something still to settle. */}
          <PlayerOutstandingBalance playerName={playerName} games={rawGames} settlements={settlements} aliasPairs={aliasPairs} />

          {!notPlayed && (
            <>
              <div className="px-5">
                {spans.length > 0 && <Seg label="Which nights" options={spans} value={span} onChange={setSpan} className="mt-5" />}

                <p className="mt-4 text-center">
                  <span
                    className={`block whitespace-nowrap font-bold leading-none ${sums.totalNet >= 0 ? "text-[#7DFF62]" : "text-[#FF6F61]"}`}
                    style={{ fontSize: figure.length > 9 ? "min(50px, 13vw)" : "min(63px, 16vw)" }}
                  >
                    <span className="sr-only">Profit </span>
                    {figure}
                  </span>
                  <span className="mt-2 block text-[14.5px] text-[#C9C4B8]">
                    {rank ? `${ordinal(rank)} of ${richList.length}, over` : "Over"} {nights.length} {nights.length === 1 ? "night" : "nights"}
                  </span>
                </p>
                {(showWinStreak || attendance) && (
                  <div className="mt-2 flex flex-wrap justify-center gap-x-4 gap-y-1 text-[14.5px] font-semibold">
                    {showWinStreak && (
                      <span className="inline-flex items-center gap-1.5">
                        <Flame size={18} aria-hidden="true" />
                        {streak.now} wins in a row
                      </span>
                    )}
                    {attendance && (
                      <span className="inline-flex items-center gap-1.5">
                        <CalendarCheck size={18} aria-hidden="true" className="shrink-0" />
                        Hasn&apos;t missed a game night in {attendance.weeks} weeks
                      </span>
                    )}
                  </div>
                )}

                <section aria-label="How it's gone" className="mt-6">
                  <Heading>How it&apos;s gone</Heading>
                  <NightChart key={span} nights={[...nights].reverse()} />
                </section>

                <section aria-label="Recent nights" className="mt-7">
                  <Heading more={{ href: "/games", label: "Everybody's nights" }}>Recent nights</Heading>
                  {nights.slice(0, allNights ? undefined : RECENT).map((s) => (
                    <Link key={s.id} href={`/games/history/${s.id}`} className={ROW}>
                      <span className="w-9 shrink-0 text-[15px] font-semibold leading-tight text-[#C9C4B8]">
                        {ordinal(s.place)} <span className="block whitespace-nowrap text-[13px]">of {s.of}</span>
                      </span>
                      <RowWords
                        title={formatGameDate(s.date, { weekday: true })}
                        detail={
                          <>
                            <span className="whitespace-nowrap">{short(s.buyIn)} in,</span> <span className="whitespace-nowrap">{short(s.cashOut)} out,</span>{" "}
                            <span className="whitespace-nowrap">{short(s.food)} food</span>
                          </>
                        }
                      />
                      <span className={`shrink-0 text-[17px] font-bold ${s.net >= 0 ? "text-[#7DFF62]" : "text-[#FF6F61]"}`}>{signed(s.net)}</span>
                      <ChevronRight size={16} aria-hidden="true" className="-ml-2 shrink-0 text-[#C9C4B8]" />
                    </Link>
                  ))}
                  {nights.length > RECENT && (
                    <button type="button" aria-expanded={allNights} onClick={() => setAllNights((v) => !v)} className={WORDS}>
                      {allNights ? "Show fewer" : `Show all ${nights.length}`}
                    </button>
                  )}
                </section>

                <section aria-label="The numbers" className="mt-7">
                  <Heading>The numbers</Heading>
                  <Facts
                    facts={[
                      { name: "Turned up", value: `${nights.length} of ${shownGames.length}` },
                      { name: "Win rate", value: `${sums.winRatePct}%`, note: `Won ${sums.winsCount} of ${nights.length}` },
                      { name: "Best night", value: sums.biggestWin > 0 ? signed(sums.biggestWin) : "None yet", tone: tone(sums.biggestWin), ...nightLink(sums.biggestWinNight, sums.biggestWin > 0) },
                      { name: "Worst night", value: sums.biggestLoss < 0 ? signed(sums.biggestLoss) : "None yet", tone: tone(Math.min(0, sums.biggestLoss)), ...nightLink(sums.biggestLossNight, sums.biggestLoss < 0) },
                      { name: "Buy-in", value: formatMoney(sums.avgBuyIn), note: "On average" },
                      { name: "Food bill", value: formatMoney(sums.totalFoodSpend), note: "All nights" },
                    ]}
                  />
                </section>

                <section aria-label="Runs" className="mt-7">
                  <Heading>Runs</Heading>
                  <Facts
                    facts={[
                      { name: "Right now", value: runs.now ? `${runs.now} ${runs.winning ? "won" : "lost"}` : "Level", tone: runs.now ? (runs.winning ? "up" : "down") : undefined },
                      { name: "Best run", value: inARow(runs.longestWin), note: "Nights won" },
                      { name: "Worst run", value: inARow(runs.longestLoss), note: "Nights lost" },
                    ]}
                  />
                </section>
              </div>

              <div className="mt-7">
                <AchievementsGrid playerName={playerName} games={games} now={now} avatarMap={avatarMap} />
              </div>
              <TrophyCabinet trophies={trophies} />

              <section aria-label="Against the others" className="mt-7 px-5">
                <Heading more={{ href: rivalsHref(playerName), label: "Compare" }}>Against the others</Heading>
                <p className="mb-2 text-[14.5px] text-[#C9C4B8]">{isMine ? "Your profit on the nights you both played." : `${playerName}'s profit on the nights they both played.`}</p>
                <ProfileRivals playerName={playerName} games={games} photoOf={photoOf} isMine={isMine} />
                {h2hEntries.length > 0 && (
                  <>
                    <h3 className="mt-6 text-[17px] font-bold">Head to head</h3>
                    <p className="mb-2 text-[14.5px] text-[#C9C4B8]">How far ahead or behind {isMine ? "you are" : `${playerName} is`}, all added up.</p>
                    <HeadToHeadList entries={h2hEntries} photoOf={photoOf} />
                  </>
                )}
              </section>
            </>
          )}

          {(points || !notPlayed) && (
            <section aria-label="Firsts and points" className="mt-7 px-5">
              <Heading>{notPlayed ? "Points" : "Firsts and points"}</Heading>
              {!notPlayed && (
                <Facts
                  facts={[
                    { name: "First night", value: formatGameDate(first.date) },
                    { name: "Latest", value: formatGameDate(latest.date) },
                  ]}
                />
              )}
              {points && <PointsRecordCard record={points} />}
            </section>
          )}

          {canEdit && (
            <section id="their-card" aria-label={isMine ? "Your card" : "Host tools"} className="mt-7 scroll-mt-28 px-5">
              <Heading>{isMine ? "Your card" : "Host tools"}</Heading>
              <input type="file" ref={fileInputRef} className="hidden" accept="image/*" onChange={handleFileChange} />
              <button type="button" disabled={isUploading} onClick={() => fileInputRef.current?.click()} className={ROW}>
                <Brass name="camera" size={27} />
                <RowWords title={avatarUrl ? "Change the photo" : "Add a photo"} />
              </button>
              {avatarUrl && (
                <button type="button" disabled={isUploading} onClick={() => openCropper(avatarUrl)} className={ROW}>
                  <Brass name="picture" size={27} />
                  <RowWords title="Move or crop the photo" />
                </button>
              )}
              {taglinesAvailable && <PlayerTaglineEditor playerName={playerName} tagline={tagline} onSaved={setTagline} />}
              {isMine && <Row icon="gear" title="Settings" href="/account" />}
              {isMine && iAmAdmin && <Row icon="host" title="Host tools" detail="Everything only a host can do" href="/admin" />}
              {!isMine && iAmAdmin && <InviteButton playerName={playerName} hasAccount={ownerUserId !== null} />}
            </section>
          )}
        </div>
      </div>

      {/* The photo is capped to the screen, so it always fits. */}
      {cropSrc && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Frame the photo"
          className={VEIL}
          onClick={() => {
            if (!isUploading) closeCropper();
          }}
        >
          <div onClick={(e) => e.stopPropagation()} className={`${SHEET} max-h-[92dvh]`}>
            <button onClick={closeCropper} disabled={isUploading} className="absolute right-3 top-3 grid size-11 place-items-center text-[#C9C4B8] hover:text-white disabled:opacity-40" aria-label="Cancel">
              <X size={22} aria-hidden="true" />
            </button>
            <h2 className="pr-12 text-[22px] font-bold leading-tight">Frame the photo</h2>
            <p className="mb-4 mt-1 text-[15px] text-[#C9C4B8]">Line your face up inside the circle. That&apos;s exactly what everyone will see.</p>
            <AvatarCropper
              src={cropSrc}
              size={Math.min(240, window.innerWidth - 96)}
              view={cropView}
              onViewChange={setCropView}
              onLoadState={(ok) => {
                setCropReady(ok);
                if (!ok) toast.error("Couldn't open that picture. Try a different one.");
              }}
            />
            <div className="mt-5 grid grid-cols-2 gap-3">
              <button type="button" onClick={closeCropper} disabled={isUploading} className={PLAIN}>
                Cancel
              </button>
              <button type="button" onClick={handleCropSave} disabled={isUploading || !cropReady} className={GO}>
                {isUploading ? "Saving…" : "Save"}
              </button>
            </div>
          </div>
        </div>
      )}
    </main>
  );
}
