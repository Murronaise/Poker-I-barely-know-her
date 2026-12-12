"use client";

// Account page running balance: one "You owe £X" / "You're owed £X" total
// across every unsettled game, with a per-game breakdown, tap-to-pay links to
// the host and an "I've paid" button per game.
//
// Same maths as the ledger (src/lib/ledger.ts): every game vs
// game_settlements, food folded in, admin excluded. Games with a pending
// "I've paid" claim still count towards the total until the host confirms,
// and are flagged as awaiting confirmation.

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { Scale, ChevronRight } from "lucide-react";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";
import { computeLedger, loadAllSettlements, type SettlementsByGame } from "@/lib/ledger";
import { type HistoricalGame } from "@/lib/historical-games";
import { fetchEffectiveGamesOrThrow } from "@/lib/game-store";
import { ADMIN_PLAYER } from "@/lib/local-store";
import {
  accountPlayerKeys,
  fetchPendingClaims,
  type PaymentClaim,
} from "@/lib/payment-claims";
import {
  activeProviders,
  buildPaymentLink,
  getHandlesFor,
  loadPaymentHandlesForPlayers,
  PROVIDER_LABEL,
  type PaymentHandles,
} from "@/lib/payment-links";
import { formatMoneyPence } from "@/lib/money";
import PaymentClaimControl from "@/components/PaymentClaimControl";
import LoadErrorNotice from "@/components/LoadErrorNotice";

type Props = {
  userId: string;
  /** Unused: this component loads games itself with the strict reader. */
  games?: HistoricalGame[];
  gamesLoaded?: boolean;
};

type Row = {
  gameId: string;
  date: string;
  location: string;
  playerName: string;
  pence: number;
};

// `games` / `gamesLoaded` come from the account page, which reads fail-soft
// (a failed read gives the 6 built-in games). Money must not be worked out
// from that, so this component loads games and ticks itself with the strict
// readers and shows "Couldn't load your balance" if either read fails.
export default function AccountBalance({ userId }: Props) {
  const [keys, setKeys] = useState<string[] | null>(null);
  const [playerName, setPlayerName] = useState<string | null>(null);
  const [settlements, setSettlements] = useState<SettlementsByGame | null>(null);
  const [games, setGames] = useState<HistoricalGame[] | null>(null);
  const [loadFailed, setLoadFailed] = useState(false);
  const [claims, setClaims] = useState<PaymentClaim[]>([]);
  const [hostHandles, setHostHandles] = useState<Map<string, PaymentHandles>>(new Map());

  const load = useCallback(async () => {
    const sb = createSupabaseBrowserClient();
    try {
      const [acct, settled, loadedGames, pending, handles] = await Promise.all([
        accountPlayerKeys(sb, userId),
        loadAllSettlements(sb, { throwOnError: true }),
        fetchEffectiveGamesOrThrow(sb),
        fetchPendingClaims(sb),
        loadPaymentHandlesForPlayers(sb, [ADMIN_PLAYER]),
      ]);
      setKeys(acct.keys);
      setPlayerName(acct.playerName);
      setSettlements(settled);
      setGames(loadedGames);
      setClaims(pending.filter((c) => c.claimedBy === userId));
      setHostHandles(handles);
      setLoadFailed(false);
    } catch (err) {
      console.error("[account-balance] load failed", err);
      setLoadFailed(true);
    }
  }, [userId]);

  const retry = () => {
    setLoadFailed(false);
    void load();
  };

  useEffect(() => {
    const t = setTimeout(() => { void load(); }, 0);
    return () => clearTimeout(t);
  }, [load]);

  const rows = useMemo<Row[]>(() => {
    if (!keys || !settlements || !games) return [];
    const ledger = computeLedger(games, settlements);
    const byId = new Map(games.map((g) => [g.id, g]));
    const out: Row[] = [];
    keys.forEach((k) => {
      const entry = ledger.get(k);
      if (!entry) return;
      entry.unsettled.forEach((s) => {
        out.push({
          gameId: s.gameId,
          date: s.date,
          location: byId.get(s.gameId)?.location ?? "",
          // Roster name as written in that game (may be an alias).
          playerName:
            byId.get(s.gameId)?.players.find((p) => p.name.toLowerCase() === k)?.name ??
            entry.displayName,
          pence: s.pence,
        });
      });
    });
    // Newest first, matching the games list order.
    const order = new Map(games.map((g, i) => [g.id, i]));
    return out.sort((a, b) => (order.get(a.gameId) ?? 0) - (order.get(b.gameId) ?? 0));
  }, [keys, settlements, games]);

  const claimFor = (gameId: string, name: string) =>
    claims.find((c) => c.gameId === gameId && c.playerKey === name.toLowerCase()) ?? null;

  const isHost = playerName?.toLowerCase() === ADMIN_PLAYER.toLowerCase();
  if (isHost) return null;

  const loading = !loadFailed && (games === null || keys === null || settlements === null);
  const total = rows.reduce((n, r) => n + r.pence, 0);
  const pendingPence = rows
    .filter((r) => r.pence < 0 && claimFor(r.gameId, r.playerName))
    .reduce((n, r) => n - r.pence, 0);
  const handles = getHandlesFor(hostHandles, ADMIN_PLAYER);
  const providers = activeProviders(handles);

  const owes = total < 0;
  const square = rows.length === 0 || Math.abs(total) < 1;
  const neutralBorder = loading || loadFailed || square;

  return (
    <section
      aria-labelledby="balance-heading"
      className={`bg-white/5 backdrop-blur-xl border rounded-2xl p-5 md:p-6 animate-fade-up ${
        neutralBorder
          ? "border-white/10"
          : owes
            ? "border-red-500/30 shadow-[0_0_24px_rgba(239,68,68,0.08)]"
            : "border-[#39FF14]/30 shadow-[0_0_24px_rgba(57,255,20,0.08)]"
      }`}
    >
      <div className="flex items-center gap-2 mb-1">
        <Scale size={18} className="text-cyan-400" aria-hidden="true" />
        <h2 id="balance-heading" className="text-lg font-black uppercase">Balance</h2>
      </div>

      {loadFailed ? (
        <LoadErrorNotice what="your balance" onRetry={retry} className="mt-3" />
      ) : loading ? (
        <div className="mt-3 space-y-2" aria-busy="true">
          <div className="h-9 w-48 bg-white/10 rounded animate-pulse" />
          <div className="h-12 bg-white/5 rounded-xl animate-pulse" />
        </div>
      ) : (keys ?? []).length === 0 ? (
        <p className="text-sm text-white/50 mt-2">
          Set your player name above to see what you owe or are owed.
        </p>
      ) : square ? (
        <p className="text-2xl md:text-3xl font-black text-[#39FF14] mt-2">All square</p>
      ) : (
        <>
          <p className="mt-2 text-2xl md:text-4xl font-black tracking-tight">
            {owes ? (
              <>You owe <span className="text-red-400 tabular-nums">{formatMoneyPence(-total)}</span></>
            ) : (
              <>You&apos;re owed <span className="text-[#39FF14] tabular-nums">{formatMoneyPence(total)}</span></>
            )}
          </p>
          <p className="text-xs text-white/40 mt-1">
            Across {rows.length} unsettled game{rows.length === 1 ? "" : "s"}
            {owes ? ` · pay ${ADMIN_PLAYER}` : ` · ${ADMIN_PLAYER} pays you`}
            {pendingPence > 0 && ` · ${formatMoneyPence(pendingPence)} awaiting confirmation`}
          </p>

          <ul className="mt-4 flex flex-col gap-2">
            {rows.map((r) => {
              const owing = r.pence < 0;
              const claim = owing ? claimFor(r.gameId, r.playerName) : null;
              return (
                <li
                  key={`${r.gameId}:${r.playerName}`}
                  className="bg-black/30 border border-white/5 hover:border-white/15 rounded-xl p-3 flex flex-col gap-2.5 transition-colors"
                >
                  <div className="flex items-center justify-between gap-3">
                    <Link
                      href={`/games/history/${encodeURIComponent(r.gameId)}`}
                      className="min-w-0 group"
                    >
                      <p className="text-sm font-bold truncate group-hover:text-[#39FF14] transition-colors flex items-center gap-1">
                        {r.date}
                        <ChevronRight size={14} className="text-white/30 group-hover:text-[#39FF14] shrink-0" aria-hidden="true" />
                      </p>
                      {r.location && <p className="text-xs text-white/40 truncate">{r.location}</p>}
                    </Link>
                    <span
                      className={`text-sm md:text-base font-black tabular-nums shrink-0 ${
                        owing ? "text-red-400" : "text-[#39FF14]"
                      }`}
                    >
                      {owing ? "−" : "+"}{formatMoneyPence(Math.abs(r.pence))}
                    </span>
                  </div>
                  {owing && (
                    <div className="flex items-center justify-between gap-2 flex-wrap pt-2 border-t border-white/5">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        {!claim && providers.length > 0 && (
                          <>
                            <span className="text-[10px] font-black tracking-widest uppercase text-white/30 mr-1">Pay:</span>
                            {providers.map((provider) => {
                              const href = buildPaymentLink(provider, handles[provider], -r.pence);
                              if (!href) return null;
                              return (
                                <a
                                  key={provider}
                                  href={href}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="inline-flex items-center justify-center min-h-10 px-3.5 rounded-xl text-[11px] font-black tracking-widest uppercase border bg-white/5 border-white/15 text-white/80 hover:bg-white/10 hover:border-white/40 hover:text-white transition-colors"
                                >
                                  {PROVIDER_LABEL[provider]}
                                </a>
                              );
                            })}
                          </>
                        )}
                      </div>
                      <PaymentClaimControl
                        gameId={r.gameId}
                        playerName={r.playerName}
                        amountPence={-r.pence}
                        initialClaim={claim}
                        viewerOwnsRow
                        isAdmin={false}
                        initialSettled={false}
                        onChanged={() => { void load(); }}
                      />
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        </>
      )}
    </section>
  );
}
