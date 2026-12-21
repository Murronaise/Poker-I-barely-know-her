// Admin-only "Pay winners" screen. Under admin-collects-all the host owes
// every winner their net; this lists them (one game with ?game=<id>, or every
// unsettled game) with a PayPal.me button pre-filled with the amount. The app
// never moves money: the host pays in PayPal, then taps "Mark paid", which
// records the payout (game_settlements) and pushes the winner.

import { redirect } from "next/navigation";
import { Banknote } from "lucide-react";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { isAdminDb } from "@/lib/auth";
import { fetchEffectiveGamesOrThrow } from "@/lib/game-store";
import { computeLedger, loadAllSettlements, openPence } from "@/lib/ledger";
import { formatGameDateShort } from "@/lib/push-sends";
import type { NettingDebt } from "@/lib/payout-netting";
import { ADMIN_PLAYER, FOOD_PAYER } from "@/lib/local-store";
import { EMPTY_PAYMENT_HANDLES, type PaymentHandles } from "@/lib/payment-links";
import BackLink from "@/components/BackLink";
import PayoutsBoard, { type PayoutItem } from "@/components/PayoutsBoard";

export const dynamic = "force-dynamic";

export default async function PayoutsPage({
  searchParams,
}: {
  searchParams: Promise<{ game?: string }>;
}) {
  const sb = await createSupabaseServerClient();
  const { data: { user } } = await sb.auth.getUser();
  if (!(await isAdminDb(sb, user?.email))) redirect("/");

  const { game: gameParam } = await searchParams;
  const [allGames, settlements] = await Promise.all([
    fetchEffectiveGamesOrThrow(sb, true),
    loadAllSettlements(sb, { throwOnError: true }),
  ]);
  const games = gameParam ? allGames.filter((g) => g.id === gameParam) : allGames;
  const singleGame = gameParam ? games[0] ?? null : null;

  // ---- Payouts: every non-admin player with a positive combined net ---------
  const adminLower = ADMIN_PLAYER.toLowerCase();
  const foodPayerLower = FOOD_PAYER.toLowerCase();
  const items: PayoutItem[] = [];
  games.forEach((g) => {
    const settled = settlements.get(g.id);
    g.players.forEach((p) => {
      const key = p.name.toLowerCase();
      if (key === adminLower) return;
      const net = p.cashOut - p.buyIn - (key === foodPayerLower ? 0 : p.food);
      const live = Math.round(net * 100);
      // Paid before the game was edited: only the difference is still due.
      const open = openPence(live, settled, key);
      const paid = open <= 0 && live > 0 && settled?.has(key) === true;
      if (open <= 0 && !paid) return;
      // Across all games, only what's still owed; for one game, show the
      // already-paid winners too so the progress count is complete.
      if (paid && !singleGame) return;
      items.push({
        gameId: g.id,
        gameLabel: `${g.date} · ${g.location}`,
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
  const ledger = computeLedger(allGames, settlements);
  const debts: Record<string, NettingDebt[]> = {};
  items.forEach((i) => {
    const k = i.playerName.toLowerCase();
    if (debts[k]) return;
    debts[k] = (ledger.get(k)?.unsettled ?? [])
      .filter((u) => u.pence < 0)
      .map((u) => ({ gameId: u.gameId, date: formatGameDateShort(u.date, u.gameId), owedPence: -u.pence }));
  });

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
    <main className="relative flex-1 md:min-h-0 md:overflow-auto bg-[radial-gradient(circle_at_top,_rgba(57,255,20,0.06)_0%,_rgba(14,17,23,1)_60%)] text-[#FAFAFA] px-4 md:px-6 xl:px-12 py-5">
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
          <span className="inline-flex items-center gap-2 rounded-md border border-[#39FF14]/30 bg-[#39FF14]/10 px-2 py-1 font-mono text-[10px] font-bold uppercase tracking-[0.2em] text-[#39FF14]">
            <span className="size-1.5 rounded-full bg-[#39FF14] shadow-[0_0_6px_rgba(57,255,20,0.9)]" aria-hidden="true" />
            Admin · Money out
          </span>
          <div className="mt-3 flex items-center gap-3">
            <div className="p-2.5 bg-[#39FF14]/10 rounded-xl border border-[#39FF14]/25 shrink-0">
              <Banknote className="text-[#39FF14]" size={22} aria-hidden="true" />
            </div>
            <h1 className="text-2xl md:text-4xl font-black tracking-tight uppercase leading-none">
              Pay winners
            </h1>
          </div>
          <p className="text-white/60 text-sm md:text-base mt-3">
            {singleGame
              ? `${singleGame.date} · ${singleGame.location}`
              : gameParam
                ? "That game wasn't found."
                : "Everyone you still owe, across every unsettled game."}
          </p>
        </header>

        <PayoutsBoard
          items={items}
          handles={handles}
          debts={debts}
          scopeGameId={singleGame?.id ?? null}
          singleGame={Boolean(singleGame)}
          allGamesHref={singleGame ? "/admin/payouts" : null}
        />
      </div>
    </main>
  );
}
