"use client";

// Account page running balance: one "You owe £X" / "You're owed £X" total
// across every unsettled game, with one button to pay the lot and the nights
// it's made of underneath (each night's own page can still be paid alone).
//
// The fetch + ledger computation live in the shared useMyBalance hook
// (src/lib/use-my-balance.ts), also used by the Home dashboard's balance
// chip (src/components/home/BalanceChip.tsx) — this component is JSX only.

import Link from "@/lib/groups/nav";
import {  ChevronRight } from "@/components/icons";
import { GO, PLAIN } from "@/components/vault/kit";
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
    <ul className={`divide-y divide-white/[0.07] ${continued ? "border-t border-white/[0.07]" : "mt-3"}`}>
      {rows.map((r) => (
        <li key={`${r.gameId}:${r.playerName}`}>
          <Link
            href={`/games/history/${encodeURIComponent(r.gameId)}`}
            className="flex min-h-12 items-center gap-2 text-[15px] font-bold transition-colors hover:text-[#7DFF62]"
          >
            <span className="min-w-0 flex-1 truncate">{r.date}</span>
            <span className={`shrink-0 font-bold ${r.pence < 0 ? "text-red-400" : "text-[#7DFF62]"}`}>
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
      <p className="mt-1 text-[26px] font-bold leading-tight">
        {owes ? (
          <>You owe <span className="text-red-400 tabular-nums">{formatMoneyPence(-total)}</span></>
        ) : (
          <>You&apos;re owed <span className="text-[#7DFF62] tabular-nums">{formatMoneyPence(total)}</span></>
        )}
      </p>
      <p className="mt-1 text-[15px] leading-snug text-[#C9C4B8]">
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
              className={`${i === 0 ? GO : PLAIN} w-full`}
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
              <summary className="flex min-h-11 cursor-pointer list-none items-center gap-1 text-[15px] font-semibold text-[#7DFF62] hover:text-white group-open:hidden [&::-webkit-details-marker]:hidden">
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
  const { loading, loadFailed, retry, accounts, square, isHost, keys } = balance;

  if (isHost && square) return null;

  return (
    <section
      id="balance"
      aria-labelledby="balance-heading"
      className="scroll-mt-24"
    >
      <h2 id="balance-heading" className="text-[19px] font-bold leading-tight">Your balance</h2>

      {loadFailed ? (
        <LoadErrorNotice what="your balance" onRetry={retry} className="mt-3" />
      ) : loading ? (
        <div className="mt-3 space-y-2" aria-busy="true">
          <div className="h-9 w-48 bg-white/10 rounded animate-pulse" />
          <div className="h-12 bg-white/5 rounded-xl animate-pulse" />
        </div>
      ) : (keys ?? []).length === 0 ? (
        <p className="mt-2 text-[15px] text-[#C9C4B8]">
          Set your player name above to see what you owe or are owed.
        </p>
      ) : square ? (
        <p className="mt-1 text-[22px] font-bold text-[#7DFF62]">All square</p>
      ) : (
        accounts.map((a) => <OneAccount key={a.hostName} account={a} />)
      )}
    </section>
  );
}
