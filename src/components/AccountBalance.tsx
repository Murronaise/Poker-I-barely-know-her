"use client";

// Account page running balance: one "You owe £X" / "You're owed £X" total
// across every unsettled game, with a per-game breakdown, tap-to-pay links to
// the host and an "I've paid" button per game.
//
// The fetch + ledger computation live in the shared useMyBalance hook
// (src/lib/use-my-balance.ts), also used by the Home dashboard's balance
// chip (src/components/home/BalanceChip.tsx) — this component is JSX only.

import Link from "next/link";
import { Scale, ChevronRight } from "lucide-react";
import { useMyBalance } from "@/lib/use-my-balance";
import { type HistoricalGame } from "@/lib/historical-games";
import { buildPaymentLink, PROVIDER_LABEL } from "@/lib/payment-links";
import { formatMoneyPence } from "@/lib/money";
import PaymentClaimControl from "@/components/PaymentClaimControl";
import LoadErrorNotice from "@/components/LoadErrorNotice";

type Props = {
  userId: string;
  /** Unused: the shared hook loads games itself with the strict reader. */
  games?: HistoricalGame[];
  gamesLoaded?: boolean;
};

export default function AccountBalance({ userId }: Props) {
  const {
    loading,
    loadFailed,
    retry,
    rows,
    total,
    owes,
    square,
    pendingPence,
    handles,
    providers,
    isHost,
    keys,
    hostName,
    claimFor,
  } = useMyBalance(userId);

  if (isHost) return null;

  const neutralBorder = loading || loadFailed || square;

  return (
    <section
      id="balance"
      aria-labelledby="balance-heading"
      className={`bg-white/5 backdrop-blur-xl border rounded-2xl p-5 md:p-6 animate-fade-up scroll-mt-24 ${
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
            {owes ? ` · pay ${hostName}` : ` · ${hostName} pays you`}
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
                        onChanged={() => { void retry(); }}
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
