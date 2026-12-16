import { notFound } from "next/navigation";
import {
  Calendar,
  Clock,
  CircleDollarSign,
  Users,
  AlertTriangle,
} from "lucide-react";
import HistoryActions from "@/components/HistoryActions";
import ShareResultsButton from "@/components/ShareResultsButton";
import AdminGameNotes from "@/components/AdminGameNotes";
import { UnlockedThisGameRow } from "@/components/UnlockedAchievements";
import GameHistoryDetails from "./GameHistoryDetails";
import { fetchGameNote } from "@/lib/game-notes-db";
import { compareGamesNewestFirst } from "@/lib/game-store";
import { withGuests } from "@/lib/guests";
import { newlyEarned } from "@/lib/achievements";
import {
  aliasMapFromPairs,
  applyAliasesToGames,
  canonicalisePlayerName,
} from "@/lib/player-aliases";
import { fetchSavedGame } from "@/lib/games-db";
import { fetchGameEventLog } from "@/lib/game-events-db";
import { fetchSideBets } from "@/lib/side-bets-db";
import { fetchGameReactions } from "@/lib/game-reactions-db";
import { computeStoryOfTheNight } from "@/lib/story-of-night";
import { computeStackTimeline } from "@/lib/stack-timeline";
import { getHistoricalGame } from "@/lib/historical-games";
import { FOOD_PAYER, ADMIN_PLAYER } from "@/lib/local-store";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { isAdminDb } from "@/lib/auth";
import { getSignedInUser } from "@/lib/supabase/current-user";
import { getSharedData } from "@/lib/shared-data";
import { fetchSettlementRecords } from "@/lib/settlements-db";
import { accountPlayerKeys } from "@/lib/account-roster-keys";
import {
  loadPaymentHandlesForPlayers,
} from "@/lib/payment-links";
import BackLink from "@/components/BackLink";
import { formatMoney } from "@/lib/money";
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
    fetchSavedGame(sb, id),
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
    fetchSettlementRecords(sb, game.id),
    // viewerKeys = the roster names this account plays under.
    user ? accountPlayerKeys(sb, user.id) : Promise.resolve({ playerName: null, keys: [] as string[] }),
    // Payment handles for every player on the roster. The helper tolerates the
    // Phase A migration not being applied yet (returns an empty map).
    adminP.then((isAdmin) =>
      loadPaymentHandlesForPlayers(sb, registeredPlayers.map((p) => p.name), isAdmin),
    ),
    // Admin notes: only fetched when the viewer is admin (RLS rejects others
    // anyway; skipping the call saves a round trip).
    adminP.then((isAdmin) => (isAdmin ? fetchGameNote(sb, game.id) : null)),
  ]);
  // Used by the existing settled-state checks; the Map form is used to
  // render "paid {time} by {who}" alongside each tick.
  const settledPlayers = new Set(settlementRecords.keys());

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
  // The unlock chips look the picture up by the merged name.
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
  const settlements = playerNets
    .filter((p) => p.net < -0.005)
    .sort((a, b) => a.net - b.net)
    .map((p) => ({
      from: p.name,
      to: ADMIN_PLAYER,
      pence: Math.round(-p.net * 100),
      buyInPence: Math.round(p.buyIn * 100),
      cashOutPence: Math.round(p.cashOut * 100),
      foodPence: Math.round(p.food * 100),
    }));

  const payouts = playerNets
    .filter((p) => p.net > 0.005)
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
    { label: "Date", value: game.date, icon: Calendar, color: "text-[#39FF14]" },
    { label: "Duration", value: game.duration, icon: Clock, color: "text-yellow-400" },
    {
      label: "Players",
      value:
        game.players.length > registeredPlayers.length
          ? `${game.players.length} (${game.players.length - registeredPlayers.length} guest${game.players.length - registeredPlayers.length === 1 ? "" : "s"})`
          : String(game.players.length),
      icon: Users, color: "text-purple-400" },
    { label: "Pot", value: formatMoney(game.totalPot), icon: CircleDollarSign, color: "text-[#39FF14]" },
  ];

  return (
    <main className="flex-1 flex flex-col md:min-h-0 md:overflow-y-auto overflow-x-hidden bg-[radial-gradient(circle_at_top,_rgba(57,255,20,0.05)_0%,_rgba(14,17,23,1)_60%)] text-[#FAFAFA] px-4 md:px-6 xl:px-12 py-5">
      {/* Header */}
      <div className="flex items-center justify-between flex-wrap gap-y-2 mb-4 shrink-0">
        <BackLink fallbackHref="/games" fallbackLabel="Games" />
        <div className="flex items-center flex-wrap gap-2 md:gap-4">
          <ShareResultsButton gameId={game.id} />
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
          <span className="hidden sm:inline font-mono text-xs tracking-widest uppercase text-white/50">
            session #{game.id}
          </span>
        </div>
      </div>

      {isDeleted && (
        <div
          role="alert"
          className="flex items-center gap-2.5 rounded-xl border border-red-500/30 bg-red-500/5 px-3.5 py-2.5 mb-4 shrink-0"
        >
          <AlertTriangle size={16} className="text-red-400 shrink-0" aria-hidden="true" />
          <p className="text-sm text-white/70">
            This game was deleted — you can still view it, but no payments can be made or changed.
          </p>
        </div>
      )}

      <div className="flex items-center gap-3 mb-5 shrink-0">
        <div className="p-2.5 bg-[#39FF14]/10 rounded-xl border border-[#39FF14]/20 shrink-0">
          <Calendar className="text-[#39FF14]" size={22} />
        </div>
        <div>
          <h1 className="text-2xl md:text-4xl font-black tracking-tight uppercase leading-none">
            {game.date}
          </h1>
          <p className="text-white/50 text-sm mt-2">
            {game.location} · {game.duration}
            <span className="md:hidden"> · {game.players.length} players</span>
          </p>
        </div>
      </div>

      {/* Facts */}
      <div className="hidden md:grid md:grid-cols-4 gap-3 mb-4 shrink-0">
        {facts.map((f) => (
          <div
            key={f.label}
            className="bg-white/5 backdrop-blur-xl border border-white/10 rounded-xl p-2.5 flex items-center gap-2.5 hover:border-white/20 transition-colors"
          >
            <div className="p-2 rounded-lg bg-black/30 border border-white/5 shrink-0">
              <f.icon className={f.color} size={16} />
            </div>
            <div className="min-w-0">
              <p className="text-xs font-bold tracking-widest uppercase text-white/40">
                {f.label}
              </p>
              <p className="text-sm md:text-base lg:text-lg font-black text-white truncate">{f.value}</p>
            </div>
          </div>
        ))}
      </div>

      {/* Admin-only notes — private context for this session. RLS gates the
          server-side fetch, this conditional gates the render. */}
      {userIsAdmin && (
        <AdminGameNotes gameId={game.id} initialNote={adminNote} />
      )}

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
        afterResults={<UnlockedThisGameRow unlocks={unlocked} avatarMap={avatarMap} />}
      />
    </main>
  );
}
