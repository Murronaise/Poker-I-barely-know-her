import { drawForGroup } from "@/lib/groups/settings-db";
import { bankerOf, foodOff, foodPayerOf } from "@/lib/night-money";
import { notFound } from "next/navigation";
import { Brass } from "@/components/icons";
import HistoryActions from "@/components/HistoryActions";
import ShareResultsButton from "@/components/ShareResultsButton";
import AdminGameNotes from "@/components/AdminGameNotes";
import { EarnedThatNight } from "@/components/UnlockedAchievements";
import NextGameVoteCard from "@/components/NextGameVoteCard";
import GameHistoryDetails from "./GameHistoryDetails";
import NightDrawer from "@/components/vault/NightDrawer";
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
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { lookupIsAdmin } from "@/lib/auth";
import { getSignedInUser } from "@/lib/supabase/current-user";
import { getSharedData } from "@/lib/shared-data";
import { fetchSettlementRecords } from "@/lib/settlements-db";
import { computeGameSettlementAmountPence, computeTickStaleness } from "@/lib/settlement-amount";
import { accountPlayerKeys } from "@/lib/account-roster-keys";
import {
  loadPaymentHandlesForPlayers,
} from "@/lib/payment-links";
import BackLink from "@/components/BackLink";
import { formatMoney } from "@/lib/money";
import { formatGameDate, gameDateKey } from "@/lib/format";
import { isGameDeletedOrThrow } from "@/lib/soft-delete-db";


export default async function HistoricalGamePage({
  groupId,
  params,
  searchParams,
}: {
  groupId: string;
  params: Promise<{ id: string }>;
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
}) {
  await drawForGroup(groupId);
  const { id } = await params;
  // ?tab=payments (the link in the WhatsApp results caption) opens the
  // Payments tab directly. Read here so the client needs no useSearchParams.
  const { tab } = await searchParams;
  const initialTab = tab === "payments" ? "payments" : "standings";
  const sb = await createSupabaseServerClient(groupId);
  // Prioritize the DB copy so that edits are loaded immediately.
  // The game itself, who is signed in (claims check, no network call) and the
  // shared cached data (all games + avatars) are independent: fetch together.
  const [savedGame, user, shared, eventLog, sideBets, reactions] = await Promise.all([
    // A failed read shows "couldn't load, try again", never "not found" or the
    // built-in seed figures.
    fetchSavedGameOrThrow(sb, id),
    getSignedInUser(sb),
    getSharedData(groupId),
    // B10: the rebuy/bust log, if this game has one — fails soft to `[]`
    // (older game, or the game_events migration not applied yet), in which
    // case GameHistoryDetails simply doesn't render the card.
    fetchGameEventLog(sb, id),
    // R6: side-bets for the night; `[]` if none or the migration isn't applied.
    fetchSideBets(sb, id),
    // M3: emoji reactions; `null` (table not applied yet) hides the row.
    fetchGameReactions(sb, id),
  ]);
  const rawGame = savedGame;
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
  const adminP = lookupIsAdmin(sb, user?.email);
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
      loadPaymentHandlesForPlayers(sb, [...registeredPlayers.map((p) => p.name), bankerOf(rawGame)], isAdmin),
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

  const totalBuyIn = game.players.reduce((s, p) => s + p.buyIn, 0);
  const totalFood = game.players.reduce((s, p) => s + p.food, 0);

  // Admin-collects-all settlement (see AGENTS.md "Settlement Flow"):
  // Everything goes through whoever held the money that night, food too: if
  // somebody else paid for that, the shares come back to them in their own
  // line. The sums are in src/lib/night-money.ts.
  //
  // The admin themselves is excluded — they can't owe themselves. Their
  // own poker performance and their food share are absorbed into the
  // admin pot at reconciliation time.
  const banker = bankerOf(rawGame);
  const adminLower = banker.toLowerCase();
  // Guests have no account: they never get a payment line (the host settles
  // with them in person; the standings tab says so).
  const nonAdminPlayers = registeredPlayers.filter(
    (p) => p.name.toLowerCase() !== adminLower,
  );

  const playerNets = nonAdminPlayers
    .map((p) => {
      const pokerNet = p.cashOut - p.buyIn;
      const foodOwed = foodOff(rawGame, p) / 100;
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
    .filter((p) => Math.abs(p.net) > 0.005 || p.buyIn > 0.005 || Math.abs(p.food) > 0.005);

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
      to: banker,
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
      from: banker,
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

  return (
    <main className="flex-1 md:min-h-0 md:overflow-y-auto overflow-x-hidden bg-[#070909] text-white">
      <div className="mx-auto w-full max-w-[520px] pb-8">
        <header className="relative flex min-h-14 items-center gap-1 pl-1.5 pr-3">
          <BackLink fallbackHref="/games" fallbackLabel="Games" arrow />
          <h1 className="mr-auto whitespace-nowrap text-[20px] font-bold leading-tight max-[359px]:text-[19px]">{formatGameDate(game.date, { weekday: true })}</h1>
          <ShareResultsButton short gameId={game.id} version={posterVersion(JSON.stringify(rawGame))} className="inline-flex min-h-11 items-center min-w-11 justify-center gap-2 px-1.5 text-[15px] font-semibold text-white disabled:opacity-60" />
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
        </header>

        {isDeleted && (
          <p role="alert" className="flex items-center gap-3 px-5 pb-3 text-[15px] font-medium leading-snug text-[#FFB45C]">
            <Brass name="bin" size={24} />
            This night was deleted. You can still look at it, but payments can&apos;t be made or changed.
          </p>
        )}

        <NightDrawer
          rows={ranked.map(({ name, net }) => ({ name, net }))}
          avatarMap={avatarMap}
          me={viewer.keys}
          pot={formatMoney(game.totalPot, { short: true })}
          where={`in the pot${game.location ? ` at ${game.location}` : ""}${game.duration ? `, ${game.duration}` : ""}`}
        />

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
          foodPayer={foodPayerOf(rawGame)}
          viewerKeys={viewer.keys}
          initialTab={initialTab}
          signedIn={Boolean(user)}
          isDeleted={isDeleted}
          eventLog={eventLog}
          story={story}
          stackTimeline={stackTimeline}
          sideBets={sideBets}
          reactions={reactions}
          badges={unlocked.length > 0 && <EarnedThatNight unlocks={unlocked} avatarMap={avatarMap} />}
          // Private to hosts: RLS gates the server-side fetch, this gates the render.
          notes={userIsAdmin && <AdminGameNotes gameId={game.id} initialNote={adminNote} />}
          next={
            !isDeleted && (
              // Tonight's game being saved means tonight's night is done with.
              <NextGameVoteCard
                playedThrough={[gameDateKey(game.date), gameDateKey(shared.games[0]?.date)].sort().at(-1)}
                className="mt-8"
              />
            )
          }
        />
      </div>
    </main>
  );
}
