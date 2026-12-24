import { notFound } from "next/navigation";
import {
  Clock,
  CircleDollarSign,
  Users,
  AlertTriangle,
} from "lucide-react";
import HistoryActions from "@/components/HistoryActions";
import ShareResultsButton from "@/components/ShareResultsButton";
import AdminGameNotes from "@/components/AdminGameNotes";
import { EarnedThatNight } from "@/components/UnlockedAchievements";
import NextGameVoteCard from "@/components/NextGameVoteCard";
import GameHistoryDetails from "./GameHistoryDetails";
import { TicketDateStub } from "@/components/SessionTicket";
import { fetchGameNote } from "@/lib/game-notes-db";
import { compareGamesNewestFirst } from "@/lib/game-store";
import { withGuests } from "@/lib/guests";
import { newlyEarned } from "@/lib/achievements";
import {
  aliasMapFromPairs,
  applyAliasesToGames,
  canonicalisePlayerName,
} from "@/lib/player-aliases";
import { fetchSavedGameOrThrow } from "@/lib/games-db";
import { fetchGameEventLog } from "@/lib/game-events-db";
import { fetchSideBets } from "@/lib/side-bets-db";
import { fetchGameReactions } from "@/lib/game-reactions-db";
import { posterVersion } from "@/lib/poster-version";
import { computeStoryOfTheNight } from "@/lib/story-of-night";
import { computeStackTimeline } from "@/lib/stack-timeline";
import { getHistoricalGame } from "@/lib/historical-games";
import { FOOD_PAYER, ADMIN_PLAYER } from "@/lib/local-store";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { isAdminDb } from "@/lib/auth";
import { getSignedInUser } from "@/lib/supabase/current-user";
import { getSharedData } from "@/lib/shared-data";
import { fetchSettlementRecords } from "@/lib/settlements-db";
import { computeGameSettlementAmountPence, computeTickStaleness } from "@/lib/settlement-amount";
import { accountPlayerKeys } from "@/lib/account-roster-keys";
import {
  loadPaymentHandlesForPlayers,
} from "@/lib/payment-links";
import Picture from "@/components/Picture";
import BackLink from "@/components/BackLink";
import { formatMoney } from "@/lib/money";
import { wonWords } from "@/lib/winner-words";
import { gameDateKey } from "@/lib/format";
import { isGameDeletedOrThrow } from "@/lib/soft-delete-db";


export default async function HistoricalGamePage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
}) {
  const { id } = await params;
  // ?tab=payments (the link in the WhatsApp results caption) opens the
  // Payments tab directly. Read here so the client needs no useSearchParams.
  const { tab } = await searchParams;
  const initialTab = tab === "payments" ? "payments" : "standings";
  const sb = await createSupabaseServerClient();
  // Prioritize the DB copy so that dynamic overrides/edits (including seed games overridden in the DB)
  // are loaded immediately, falling back to the hardcoded seed array.
  // The game itself, who is signed in (claims check, no network call) and the
  // shared cached data (all games + avatars) are independent: fetch together.
  const [savedGame, user, shared, eventLog, sideBets, reactions] = await Promise.all([
    // A failed read shows "couldn't load, try again", never "not found" or the
    // built-in seed figures.
    fetchSavedGameOrThrow(sb, id),
    getSignedInUser(sb),
    getSharedData(),
    // B10: the rebuy/bust log, if this game has one — fails soft to `[]`
    // (older game, or the game_events migration not applied yet), in which
    // case GameHistoryDetails simply doesn't render the card.
    fetchGameEventLog(sb, id),
    // R6: side-bets for the night; `[]` if none or the migration isn't applied.
    fetchSideBets(sb, id),
    // M3: emoji reactions; `null` (table not applied yet) hides the row.
    fetchGameReactions(sb, id),
  ]);
  const rawGame = savedGame ?? getHistoricalGame(id);
  if (!rawGame) notFound();
  // `rawGame.players` is registered players only (what stats use); `game`
  // below puts this night's one-night guests back in, because this page is
  // that game's own record. Stats, achievements and payments below are still
  // fed the guest-free rawGame / registered subset.
  const game = withGuests(rawGame);
  const registeredPlayers = game.players.filter((p) => !p.guest);
  // Everything below only needs the game and the user, so run it side by side
  // instead of one round trip after another. The handles and the admin note
  // wait only for the admin check.
  const adminP = isAdminDb(sb, user?.email);
  // Viewing a deleted game is allowed (just not acting on it) — a failed
  // check here fails OPEN (assume not deleted) so a blip never blocks the
  // page itself; the stricter backend guard (gameActionBlock) still refuses
  // any real mutation if this is wrong.
  const isDeletedP = isGameDeletedOrThrow(sb, game.id).catch((err) => {
    console.error("[games/history] deleted-game check failed", err);
    return false;
  });
  // Without these the page would say nobody's paid, so it has a second go and
  // then gives up, to the "try again" page.
  const readPayments = () => fetchSettlementRecords(sb, game.id, { throwOnError: true });
  const paymentsP = readPayments().catch(readPayments);
  // viewerKeys = the roster names this account plays under. Without them the
  // page still shows the night, just not what's theirs.
  const nobody = { playerName: null, keys: [] as string[] };
  const viewerP = user
    ? accountPlayerKeys(sb, user.id).catch((err) => {
        console.error("[games/history] viewer's names failed", err);
        return nobody;
      })
    : nobody;
  const [
    userIsAdmin,
    isDeleted,
    settlementRecords,
    viewer,
    paymentHandles,
    adminNote,
  ] = await Promise.all([
    adminP,
    isDeletedP,
    paymentsP,
    viewerP,
    // Payment handles for every player on the roster. The helper tolerates the
    // Phase A migration not being applied yet (returns an empty map).
    adminP.then((isAdmin) =>
      loadPaymentHandlesForPlayers(sb, registeredPlayers.map((p) => p.name), isAdmin),
    ),
    // Admin notes: only fetched when the viewer is admin (RLS rejects others
    // anyway; skipping the call saves a round trip).
    adminP.then((isAdmin) => (isAdmin ? fetchGameNote(sb, game.id) : null)),
  ]);
  // Settled = ticked, and the game hasn't been edited since in a way that
  // leaves something open. The records themselves (below) carry "paid {time}
  // by {who}" and the amount, for both cases.
  const staleTick = (name: string) =>
    computeTickStaleness(
      true,
      settlementRecords.get(name.toLowerCase())?.settledAmountPence,
      computeGameSettlementAmountPence(rawGame, name) ?? 0,
    );
  const settledPlayers = new Set(
    [...settlementRecords.keys()].filter((key) => !staleTick(key).stale),
  );

  // Avatar URLs for this roster, from the shared cache (no database call).
  const avatarMap: Record<string, string> = {};
  for (const p of registeredPlayers) {
    const url = shared.avatarMap[p.name];
    if (url) avatarMap[p.name] = url;
  }

  // Achievements this game unlocked: games up to and including it vs before.
  // Badges are stats, so name merges apply here ("Tobby" earns it for "Toby").
  const aliases = aliasMapFromPairs(shared.aliasPairs);
  const [statGame] = applyAliasesToGames([rawGame], aliases);
  const allGames = applyAliasesToGames(
    shared.games.filter((g) => g.id !== game.id),
    aliases,
  );
  const upToHere = [statGame, ...allGames.filter((g) => compareGamesNewestFirst(g, statGame) > 0)];
  const unlocked = newlyEarned(upToHere.slice(1), upToHere);
  // The cards for them look the picture up by the merged name.
  for (const p of registeredPlayers) {
    const canonical = canonicalisePlayerName(p.name, aliases);
    const url = shared.avatarMap[canonical] ?? shared.avatarMap[p.name];
    if (url && canonical !== p.name) avatarMap[canonical] = url;
  }

  // Net = pure poker performance (cash-out minus buy-in). Food is handled
  // separately via the food-settlement section, so we don't subtract it here.
  const ranked = [...game.players]
    .map((p) => ({ ...p, net: p.cashOut - p.buyIn }))
    .sort((a, b) => b.net - a.net);

  // Level to the penny shares it.
  const best = Math.round((ranked[0]?.net ?? 0) * 100);
  const winners = best > 0 ? ranked.filter((p) => Math.round(p.net * 100) === best) : [];
  const nightKey = gameDateKey(game.date);
  const nightName = nightKey
    ? new Date(`${nightKey}T12:00:00Z`).toLocaleDateString("en-GB", { weekday: "long", timeZone: "UTC" })
    : "Poker";

  const totalBuyIn = game.players.reduce((s, p) => s + p.buyIn, 0);
  const totalFood = game.players.reduce((s, p) => s + p.food, 0);

  // Admin-collects-all settlement (see AGENTS.md "Settlement Flow"):
  //   - Poker portion (cashOut − buyIn) routes through ADMIN_PLAYER.
  //   - Food portion routes through FOOD_PAYER.
  // When the two are the same person (today's default), every non-admin
  // player has a single combined transaction. When they differ, we still
  // render one row per player but the receiver text reflects the food
  // payer for any line where the food portion dominates.
  //
  // The admin themselves is excluded — they can't owe themselves. Their
  // own poker performance and their food share are absorbed into the
  // admin pot at reconciliation time.
  const adminLower = ADMIN_PLAYER.toLowerCase();
  const foodPayerLower = FOOD_PAYER.toLowerCase();
  // Guests have no account: they never get a payment line (the host settles
  // with them in person; the standings tab says so).
  const nonAdminPlayers = registeredPlayers.filter(
    (p) => p.name.toLowerCase() !== adminLower,
  );

  const playerNets = nonAdminPlayers
    .map((p) => {
      const pokerNet = p.cashOut - p.buyIn;
      // Food is always paid TO the food payer regardless of whose net is
      // positive on the poker side — so we represent the food share as a
      // separate negative contribution to the player's combined net.
      const isFoodPayer = p.name.toLowerCase() === foodPayerLower;
      const foodOwed = isFoodPayer ? 0 : p.food;
      return {
        name: p.name,
        buyIn: p.buyIn,
        cashOut: p.cashOut,
        food: foodOwed,
        pokerNet,
        // Combined net, used to decide debtor vs creditor when admin === food
        // payer (the common case). For the split case the rendering still
        // shows the combined number but the totals reconcile correctly.
        net: pokerNet - foodOwed,
      };
    })
    .filter((p) => Math.abs(p.net) > 0.005 || p.buyIn > 0.005 || p.food > 0.005);

  // When admin and food payer are the same person, "to" / "from" reads as
  // that single name in every row. When they differ, we annotate the lead
  // settlement with admin but keep food breakdown on the line so the
  // payer/receiver picture stays legible.
  // Someone edited to dead level after being ticked still has money to go back
  // the other way, so they keep a row.
  const openWhenLevel = (p: { name: string; net: number }) => {
    if (Math.abs(p.net) > 0.005) return 0;
    const tick = staleTick(p.name);
    return tick.stale ? tick.openPence : 0;
  };
  const settlements = playerNets
    .filter((p) => p.net < -0.005 || openWhenLevel(p) < 0)
    .sort((a, b) => a.net - b.net)
    .map((p) => ({
      from: p.name,
      to: ADMIN_PLAYER,
      pence: Math.abs(Math.round(p.net * 100)),
      buyInPence: Math.round(p.buyIn * 100),
      cashOutPence: Math.round(p.cashOut * 100),
      foodPence: Math.round(p.food * 100),
    }));

  const payouts = playerNets
    .filter((p) => p.net > 0.005 || openWhenLevel(p) > 0)
    .sort((a, b) => b.net - a.net)
    .map((p) => ({
      to: p.name,
      from: ADMIN_PLAYER,
      pence: Math.round(p.net * 100),
      buyInPence: Math.round(p.buyIn * 100),
      cashOutPence: Math.round(p.cashOut * 100),
      foodPence: Math.round(p.food * 100),
    }));

  // F9 "story of the night": first out / most rebuys / biggest comeback,
  // derived from the B10 event log (eventLog) plus each player's actual
  // final poker net (the log has no "cash out" event — see
  // src/lib/story-of-night.ts). `[]` eventLog (no log, or the game_events
  // migration not applied yet) means every line comes back null.
  const finalNetPenceByPlayer = new Map(
    game.players.map((p) => [p.name.toLowerCase(), Math.round((p.cashOut - p.buyIn) * 100)]),
  );
  const story = computeStoryOfTheNight(eventLog, finalNetPenceByPlayer);

  // R2 "stack timeline": each player's money-on-the-table line, from the same
  // log plus what each player actually cashed out with. `null` (no log, or
  // nothing worth drawing) means the card doesn't render.
  const stackTimeline = computeStackTimeline(
    eventLog,
    new Map(game.players.map((p) => [p.name.toLowerCase(), Math.round(p.cashOut * 100)])),
  );

  const facts = [
    ...(game.duration ? [{ label: "Lasted", value: game.duration, icon: Clock, color: "text-blue-400" }] : []),
    {
      label: "Players",
      value:
        game.players.length > registeredPlayers.length
          ? `${game.players.length} (${game.players.length - registeredPlayers.length} guest${game.players.length - registeredPlayers.length === 1 ? "" : "s"})`
          : String(game.players.length),
      icon: Users, color: "text-violet-400" },
    { label: "Pot", value: formatMoney(game.totalPot), icon: CircleDollarSign, color: "text-cyan-400" },
  ];

  return (
    <main className="flex-1 flex flex-col md:min-h-0 md:overflow-y-auto overflow-x-hidden bg-[radial-gradient(circle_at_top,_rgba(57,255,20,0.05)_0%,_rgba(14,17,23,1)_60%)] text-[#FAFAFA] px-4 md:px-6 xl:px-12 py-5">
      {/* Header */}
      <div className="flex items-center justify-between flex-wrap gap-y-2 mb-4 shrink-0">
        <BackLink fallbackHref="/games" fallbackLabel="Games" />
        <div className="flex items-center flex-wrap gap-2 md:gap-4">
          <ShareResultsButton gameId={game.id} version={posterVersion(JSON.stringify(rawGame))} />
          <HistoryActions
            gameId={game.id}
            isAdmin={userIsAdmin}
            game={game}
            requiredPayers={[
              ...settlements.map((s) => s.from),
              ...payouts.map((p) => p.to),
            ]}
            initialSettledKeys={Array.from(settledPlayers)}
            isDeleted={isDeleted}
          />
        </div>
      </div>

      {isDeleted && (
        <div
          role="alert"
          className="flex items-center gap-2.5 rounded-xl border border-red-500/30 bg-red-500/5 px-3.5 py-2.5 mb-4 shrink-0"
        >
          <AlertTriangle size={16} className="text-red-400 shrink-0" aria-hidden="true" />
          <p className="text-sm text-white/70">
            This night was deleted. You can still look at it, but payments can&apos;t be made or changed.
          </p>
        </div>
      )}

      {/* Who won, first. A ticket stub carries the date (same stub as the Past
          Sessions list), and a strip along the bottom has the night's figures. */}
      <div className="rise-in relative mb-4 shrink-0 rounded-2xl p-[1.5px] bg-[linear-gradient(135deg,#39FF14,rgba(34,211,238,0.35)_40%,rgba(255,255,255,0.08)_65%,rgba(34,211,238,0.45))] shadow-[0_0_36px_rgba(57,255,20,0.08)]">
        <div className="relative overflow-hidden rounded-[14.5px] bg-[linear-gradient(160deg,#15211b,#10141b_60%)]">
          <div aria-hidden="true" className="pointer-events-none absolute inset-0 opacity-40 bg-[repeating-linear-gradient(135deg,rgba(255,255,255,0.025)_0_1px,transparent_1px_7px)]" />
          <div className="relative flex items-stretch">
            <TicketDateStub date={game.date} foot="year" className="w-[64px] md:w-[76px]" />
            <div aria-hidden="true" className="relative w-px shrink-0 bg-[repeating-linear-gradient(to_bottom,rgba(255,255,255,0.2)_0_3px,transparent_3px_7px)]">
              <span className="absolute -top-[6px] -left-[5px] h-[10px] w-[11px] rounded-b-full bg-[#0E1117] border-b border-white/10" />
            </div>
            <div className="flex-1 min-w-0 px-3.5 py-3 md:px-5 md:py-4">
              <p className="text-sm leading-snug text-white/70">
                {nightName} at {game.location}
              </p>
              <h1 className="mt-1 text-[1.4rem] md:text-4xl font-black tracking-tight leading-[1.1] text-balance">
                <span className="sr-only">{game.date}: </span>
                {winners.length === 0 ? "Everyone broke even" : wonWords(winners.map((w) => w.name))}
              </h1>
              {winners.length > 0 && (
                <p className="mt-1 text-2xl md:text-3xl font-black leading-none tabular-nums text-[#39FF14] drop-shadow-[0_0_12px_rgba(57,255,20,0.35)]">
                  {formatMoney(winners[0].net, { signed: true })}
                  {winners.length > 1 && <span className="text-base text-white/70"> each</span>}
                </p>
              )}
            </div>
            {winners.length > 0 && (
              <span className="relative my-3 mr-3 block w-[56px] min-[375px]:w-[72px] shrink-0 md:mr-6 md:w-[92px]">
                <Picture name="cup" eager className="absolute inset-0 h-full w-full object-contain drop-shadow-[0_8px_18px_rgba(0,0,0,0.6)]" />
              </span>
            )}
          </div>

          {/* Figures */}
          <dl className="relative grid auto-cols-fr grid-flow-col border-t border-dashed border-white/15 divide-x divide-white/10 bg-black/25">
            {facts.map((f) => (
                <div key={f.label} className="min-w-0 px-2.5 py-2.5 md:px-4 md:py-3">
                  <dt className="flex items-center gap-1 text-sm font-black text-white/70">
                    <f.icon className={`${f.color} shrink-0`} size={11} aria-hidden="true" />
                    {f.label}
                  </dt>
                  <dd className={`mt-0.5 font-mono text-sm md:text-lg font-black tabular-nums truncate ${f.label === "Pot" ? "text-cyan-400 drop-shadow-[0_0_8px_rgba(34,211,238,0.35)]" : "text-white"}`}>
                    {f.value}
                  </dd>
                </div>
              ))}
          </dl>
        </div>
      </div>

      {/* Tabbed Standing/Results & Payments/Settlements Control */}
      <GameHistoryDetails
        game={game}
        ranked={ranked}
        avatarMap={avatarMap}
        settlements={settlements}
        payouts={payouts}
        userIsAdmin={userIsAdmin}
        settledPlayersList={Array.from(settledPlayers)}
        paymentHandles={paymentHandles}
        settlementRecordsRaw={Object.fromEntries(settlementRecords)}
        totalBuyIn={totalBuyIn}
        totalFood={totalFood}
        viewerKeys={viewer.keys}
        initialTab={initialTab}
        signedIn={Boolean(user)}
        isDeleted={isDeleted}
        eventLog={eventLog}
        story={story}
        stackTimeline={stackTimeline}
        sideBets={sideBets}
        reactions={reactions}
        afterResults={
          <>
            {/* Private to admins: RLS gates the server-side fetch, this gates the render. */}
            {userIsAdmin && <AdminGameNotes gameId={game.id} initialNote={adminNote} />}
            {!isDeleted && (
              // Tonight's game being saved means tonight's night is done with.
              <NextGameVoteCard
                playedThrough={[gameDateKey(game.date), gameDateKey(shared.games[0]?.date)].sort().at(-1)}
                className="mb-6 shrink-0"
              />
            )}
            <EarnedThatNight unlocks={unlocked} avatarMap={avatarMap} />
          </>
        }
      />
    </main>
  );
}
