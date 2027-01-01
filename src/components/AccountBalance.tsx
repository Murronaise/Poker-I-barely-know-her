"use client";

// Account page running balance: one "You owe £X" / "You're owed £X" total
// across every unsettled game, with one button to pay the lot and the nights
// it's made of underneath (each night's own page can still be paid alone).
//
// The fetch + ledger computation live in the shared useMyBalance hook
// (src/lib/use-my-balance.ts), also used by the Home dashboard's balance
// chip (src/components/home/BalanceChip.tsx) — this component is JSX only.

import Link from "@/lib/groups/nav";
import { Scale, ChevronRight } from "@/components/icons";
import { type MyAccount, type MyBalance } from "@/lib/use-my-balance";
import { buildPaymentLink, PROVIDER_LABEL } from "@/lib/payment-links";
import { formatMoneyPence } from "@/lib/money";
import LoadErrorNotice from "@/components/LoadErrorNotice";

type Props = {
  /** The page has already loaded it, to decide where this card goes. */
  balance: MyBalance;
};

/** How many nights show before "more nights". */
const SHOWN = 3;

type Row = MyAccount["rows"][number];

/** The nights a balance is made of, each a link to that night. */
function NightList({ rows, continued = false }: { rows: Row[]; continued?: boolean }) {
  return (
    <ul className={`divide-y divide-white/[0.07] ${continued ? "border-t border-white/[0.07]" : "mt-4"}`}>
      {rows.map((r) => (
        <li key={`${r.gameId}:${r.playerName}`}>
          <Link
            href={`/games/history/${encodeURIComponent(r.gameId)}`}
            className="flex min-h-12 items-center gap-2 text-[15px] font-bold transition-colors hover:text-[#7DFF62]"
          >
            <span className="min-w-0 flex-1 truncate">{r.date}</span>
            <span className={`shrink-0 font-black tabular-nums ${r.pence < 0 ? "text-red-400" : "text-[#7DFF62]"}`}>
              {formatMoneyPence(r.pence, { signed: true })}
            </span>
            <ChevronRight size={15} className="shrink-0 text-white/50" aria-hidden="true" />
          </Link>
        </li>
      ))}
    </ul>
  );
}

/** What you and one person have between you, and the buttons to pay it. */
function OneAccount({ account }: { account: MyAccount }) {
  const { rows, total, owes, handles, providers, hostName } = account;
  const payLinks = providers.flatMap((provider) => {
    const href = buildPaymentLink(provider, handles[provider], -total);
    return href ? [{ provider, href }] : [];
  });
  return (
    <div className="[&+&]:mt-6 [&+&]:border-t [&+&]:border-white/10 [&+&]:pt-4">
      <p className="mt-2 text-2xl md:text-4xl font-black tracking-tight">
        {owes ? (
          <>You owe <span className="text-red-400 tabular-nums">{formatMoneyPence(-total)}</span></>
        ) : (
          <>You&apos;re owed <span className="text-[#7DFF62] tabular-nums">{formatMoneyPence(total)}</span></>
        )}
      </p>
      <p className="mt-1 text-[15px] leading-snug text-white/70">
        {owes ? `To ${hostName}` : `From ${hostName}`}, for {rows.length === 1 ? rows[0].date : `${rows.length} nights`}
      </p>

      {owes && payLinks.length > 0 && (
        <div className="mt-4 flex flex-col gap-2">
          {payLinks.map(({ provider, href }, i) => (
            <a
              key={provider}
              href={href}
              target="_blank"
              rel="noopener noreferrer"
              className={`inline-flex min-h-12 items-center justify-center rounded-xl border px-4 text-base font-black transition-all active:translate-y-px ${
                i === 0
                  ? "border-[#7DFF62]/50 bg-[#7DFF62]/15 text-[#7DFF62] hover:bg-[#7DFF62]/25 hover:shadow-[0_0_20px_rgba(57,255,20,0.4)]"
                  : "border-white/15 bg-white/5 text-white/85 hover:border-white/40 hover:text-white"
              }`}
            >
              Pay {rows.length > 1 ? "it all" : formatMoneyPence(-total)} with {PROVIDER_LABEL[provider]}
            </a>
          ))}
        </div>
      )}

      {rows.length > 1 && (
        <>
          <NightList rows={rows.slice(0, SHOWN)} />
          {rows.length > SHOWN && (
            <details className="group">
              <summary className="flex min-h-11 cursor-pointer list-none items-center gap-1 text-sm font-bold text-cyan-300 hover:text-cyan-200 group-open:hidden [&::-webkit-details-marker]:hidden">
                {rows.length - SHOWN} more {rows.length - SHOWN === 1 ? "night" : "nights"}
                <ChevronRight size={15} className="rotate-90" aria-hidden="true" />
              </summary>
              <NightList rows={rows.slice(SHOWN)} continued />
            </details>
          )}
        </>
      )}
    </div>
  );
}

export default function AccountBalance({ balance }: Props) {
  const { loading, loadFailed, retry, accounts, owes, square, isHost, keys } = balance;

  if (isHost && square) return null;

  const neutralBorder = loading || loadFailed || square;

  return (
    <section
      id="balance"
      aria-labelledby="balance-heading"
      className={`bg-white/5 backdrop-blur-xl border rounded-2xl p-5 md:p-6 animate-fade-up scroll-mt-24 ${
        neutralBorder
          ? "border-white/10"
          : owes
            ? "border-red-500/30 shadow-[0_0_24px_rgba(255,111,97,0.08)]"
            : "border-[#7DFF62]/30 shadow-[0_0_24px_rgba(57,255,20,0.08)]"
      }`}
    >
      <div className="flex items-center gap-2 mb-1">
        <Scale size={18} className="text-cyan-400" aria-hidden="true" />
        <h2 id="balance-heading" className="text-lg font-black tracking-tight">Your balance</h2>
      </div>

      {loadFailed ? (
        <LoadErrorNotice what="your balance" onRetry={retry} className="mt-3" />
      ) : loading ? (
        <div className="mt-3 space-y-2" aria-busy="true">
          <div className="h-9 w-48 bg-white/10 rounded animate-pulse" />
          <div className="h-12 bg-white/5 rounded-xl animate-pulse" />
        </div>
      ) : (keys ?? []).length === 0 ? (
        <p className="text-sm text-white/60 mt-2">
          Set your player name above to see what you owe or are owed.
        </p>
      ) : square ? (
        <p className="text-2xl md:text-3xl font-black text-[#7DFF62] mt-2">All square</p>
      ) : (
        accounts.map((a) => <OneAccount key={a.hostName} account={a} />)
      )}
    </section>
  );
}
