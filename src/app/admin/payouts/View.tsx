// Admin-only "Pay winners" screen. Under admin-collects-all the host owes
// every winner their net; this lists them (one game with ?game=<id>, or every
// unsettled game) with a PayPal.me button pre-filled with the amount. The app
// never moves money: the host pays in PayPal, then taps "Mark paid", which
// records the payout (game_settlements) and pushes the winner.

import { drawForGroup } from "@/lib/groups/settings-db";
import { Banknote } from "@/components/icons";
import { fetchEffectiveGamesOrThrow } from "@/lib/game-store";
import { ledgersByBanker, loadAllSettlements, openPence } from "@/lib/ledger";
import { bankerOf, nightPence } from "@/lib/night-money";
import { formatGameDateShort } from "@/lib/push-sends";
import type { NettingDebt } from "@/lib/payout-netting";
import { EMPTY_PAYMENT_HANDLES, type PaymentHandles } from "@/lib/payment-links";
import { formatGameDate } from "@/lib/format";
import { getSharedData } from "@/lib/shared-data";
import BackLink from "@/components/BackLink";
import PayoutsBoard, { type PayoutItem } from "@/components/PayoutsBoard";
import { hostPage } from "@/lib/groups/page";

export default async function View({ groupId, searchParams }: {
  groupId: string;
  searchParams: Promise<{ game?: string }>;
}) {
  await drawForGroup(groupId);
  const { sb, name: me } = await hostPage(groupId, "/admin/payouts");

  const { game: gameParam } = await searchParams;
  const [avatarMap, allGames, settlements] = await Promise.all([
    getSharedData(groupId).then((d) => d.avatarMap, () => ({}) as Record<string, string>),
    fetchEffectiveGamesOrThrow(sb, true),
    loadAllSettlements(sb, { throwOnError: true }),
  ]);
  const games = gameParam ? allGames.filter((g) => g.id === gameParam) : allGames;
  const singleGame = gameParam ? games[0] ?? null : null;

  // ---- Payouts: every non-admin player with a positive combined net ---------
  const items: (PayoutItem & { banker: string })[] = [];
  games.forEach((g) => {
    const settled = settlements.get(g.id);
    g.players.forEach((p) => {
      const key = p.name.toLowerCase();
      const live = nightPence(g, p.name);
      if (live === null) return;
      // Paid before the game was edited: only the difference is still due.
      const open = openPence(live, settled, key);
      const paid = open <= 0 && live > 0 && settled?.has(key) === true;
      if (open <= 0 && !paid) return;
      // Across all games, only what's still owed; for one game, show the
      // already-paid winners too so the progress count is complete.
      if (paid && !singleGame) return;
      items.push({
        banker: bankerOf(g),
        gameId: g.id,
        gameLabel: formatGameDate(g.date, { weekday: true }),
        playerName: p.name,
        pence: paid ? live : open,
        paid,
      });
    });
  });

  // ---- B11: what each winner still owes the host from OTHER games -------------
  // Always worked out from every game (not just the one on screen), straight
  // from the ledger so settled games never count twice. Oldest first, which is
  // the order the netting rule cancels them in.
  // Only debts to the same person: what they owe Kai can't come off what Toby owes them.
  const everyone = ledgersByBanker(allGames, settlements).map(({ banker, ledger }) => {
    const theirs = items.filter((i) => i.banker.toLowerCase() === banker.toLowerCase());
    const debts: Record<string, NettingDebt[]> = {};
    theirs.forEach((i) => {
      const k = i.playerName.toLowerCase();
      debts[k] ??= (ledger.get(k)?.unsettled ?? [])
        .filter((u) => u.pence < 0)
        .map((u) => ({ gameId: u.gameId, date: formatGameDateShort(u.date, u.gameId), owedPence: -u.pence }));
    });
    return { banker, items: theirs, debts };
  });
  const paying = everyone.filter((b) => b.items.length > 0);
  const boards = paying.length > 0 ? paying : everyone.slice(0, 1);
  const isMe = (banker: string) => banker.toLowerCase() === me.toLowerCase();
  const allMine = boards.every((b) => isMe(b.banker));

  // ---- Winners' payment handles (roster names may be aliases) ------------------
  const [usersRes, aliasesRes] = await Promise.all([
    sb.from("users").select("player_name, monzo_handle, paypal_handle"),
    sb.from("player_aliases").select("alias_lower, canonical_name"),
  ]);
  const aliases = new Map<string, string>();
  ((aliasesRes.data ?? []) as { alias_lower: string; canonical_name: string }[]).forEach((a) =>
    aliases.set(a.alias_lower.trim().toLowerCase(), a.canonical_name.toLowerCase()),
  );
  const handlesByCanonical = new Map<string, PaymentHandles>();
  ((usersRes.data ?? []) as {
    player_name: string | null;
    monzo_handle: string | null;
    paypal_handle: string | null;
  }[]).forEach((u) => {
    if (!u.player_name) return;
    const k = u.player_name.toLowerCase();
    handlesByCanonical.set(aliases.get(k) ?? k, {
      monzo: u.monzo_handle,
      paypal: u.paypal_handle,
    });
  });
  const handles: Record<string, PaymentHandles> = {};
  items.forEach((i) => {
    const k = i.playerName.toLowerCase();
    handles[k] = handlesByCanonical.get(aliases.get(k) ?? k) ?? EMPTY_PAYMENT_HANDLES;
  });

  return (
    <main className="relative flex-1 md:min-h-0 md:overflow-auto bg-[radial-gradient(circle_at_top,_rgba(57,255,20,0.06)_0%,_rgba(7,9,9,1)_60%)] text-[#FBF2E0] px-4 md:px-6 xl:px-12 py-5">
      {/* Faint console grid behind the header, fading out downwards. Green,
          not cyan: this is the one admin tool that deals in real money. */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 h-64 bg-[linear-gradient(rgba(57,255,20,0.04)_1px,transparent_1px),linear-gradient(90deg,rgba(57,255,20,0.04)_1px,transparent_1px)] bg-[size:28px_28px] [mask-image:linear-gradient(to_bottom,black,transparent)]"
      />
      <div className="relative max-w-3xl mx-auto">
        <BackLink
          fallbackHref={singleGame ? `/games/history/${encodeURIComponent(singleGame.id)}` : "/admin"}
          fallbackLabel={singleGame ? "Game" : "Admin"}
          className="mb-6"
        />

        <header className="mb-6 animate-fade-up">
          <div className="flex items-center gap-3">
            <div className="p-2.5 bg-[#7DFF62]/10 rounded-xl border border-[#7DFF62]/25 shrink-0">
              <Banknote className="text-[#7DFF62]" size={22} aria-hidden="true" />
            </div>
            <h1 className="text-2xl md:text-4xl font-black tracking-tight leading-none">
              Pay winners
            </h1>
          </div>
          <p className="text-white/60 text-sm md:text-base mt-3">
            {singleGame
              ? `${singleGame.date} · ${singleGame.location}`
              : gameParam
                ? "That night wasn't found."
                : `Everyone ${allMine ? "you still owe" : "still to be paid"}, from every night that isn't settled.`}
          </p>
        </header>

        {boards.map((b, i) => (
          <section key={b.banker} className={i > 0 ? "mt-9" : undefined}>
            {!allMine && <h2 className="mb-3 text-2xl font-black leading-none tracking-tight">{isMe(b.banker) ? "From you" : `From ${b.banker}`}</h2>}
            <PayoutsBoard
              items={b.items}
              payer={isMe(b.banker) ? null : b.banker}
              banker={b.banker}
              avatarMap={avatarMap}
              handles={handles}
              debts={b.debts}
              scopeGameId={singleGame?.id ?? null}
              singleGame={Boolean(singleGame)}
              allGamesHref={singleGame ? "/admin/payouts" : null}
            />
          </section>
        ))}
      </div>
    </main>
  );
}
