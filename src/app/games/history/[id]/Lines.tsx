"use client";

// One payment of the night: who pays who, how it's made up, ways to pay, and whether it's been done.

import type { Ref } from "react";
import PlayerAvatar from "@/components/PlayerAvatar";
import SettlementSettleButton from "@/components/SettlementSettleButton";
import { formatCurrency } from "@/lib/format";
import { activeProviders, buildPaymentLink, PROVIDER_LABEL, type PaymentHandles } from "@/lib/payment-links";
import { computeTickStaleness } from "@/lib/settlement-amount";
import type { SettlementRecord } from "@/lib/settlements-db";

export type Payment = { from: string; to: string; pence: number; buyInPence: number; cashOutPence: number; foodPence: number };

/** The buy-in, cash-out and food behind a payment. */
function madeUpOf({ buyInPence, cashOutPence, foodPence }: Payment): string {
  return [
    [buyInPence, "in"],
    [cashOutPence, "out"],
    [foodPence, "food"],
    // They paid for it, so everyone else's shares come to them.
    [-foodPence, "food back"],
  ]
    .filter(([pence]) => (pence as number) > 0)
    .map(([pence, words]) => `${formatCurrency((pence as number) / 100)}\u00a0${words}`)
    .join(", ");
}

export default function PaymentLine({
  payment: p,
  player,
  gameId,
  tick,
  settled,
  handles,
  avatarMap,
  isHost,
  isDeleted,
  mine = false,
  when,
  rowRef,
}: {
  payment: Payment;
  /** Whose line it is: the one of the two who isn't the host. */
  player: string;
  gameId: string;
  tick: SettlementRecord | null;
  settled: boolean;
  /** How to pay whoever's getting it. */
  handles: PaymentHandles;
  avatarMap: Record<string, string>;
  isHost: boolean;
  isDeleted: boolean;
  /** The viewer's own, still to pay. */
  mine?: boolean;
  /** "3d ago" */
  when: (iso: string) => string;
  rowRef?: Ref<HTMLLIElement>;
}) {
  const paysIn = player === p.from;
  const host = paysIn ? p.to : p.from;
  const staleness = computeTickStaleness(tick !== null, tick?.settledAmountPence, paysIn ? -p.pence : p.pence);
  const paid = tick !== null && !staleness.stale;
  const amount = formatCurrency(p.pence / 100);
  // Only the host needs the winners' own details.
  const links = tick || !(paysIn || isHost) ? [] : activeProviders(handles).flatMap((provider) => {
    const href = buildPaymentLink(provider, handles[provider], p.pence);
    return href ? [{ provider, href }] : [];
  });
  return (
    <li ref={rowRef} className={`relative scroll-mt-24 border-b border-white/[0.08] py-3 ${mine ? "-mx-5 border-l-4 border-l-[#7DFF62] bg-[#7DFF62]/[0.07] pl-4 pr-5" : ""}`}>
      <div className="flex gap-3">
        <PlayerAvatar name={player} avatarUrl={avatarMap[player]} size={44} festiveHat="none" className="shrink-0 rounded-full" />
        <div className="min-w-0 flex-1">
          <div className="flex min-h-11 items-center justify-between gap-2.5">
            <p className={`min-w-0 text-[17px] font-bold leading-tight [overflow-wrap:anywhere] ${paid ? "text-[#C9C4B8]" : "text-white"}`}>
              {p.from} {paid ? "paid" : "owes"} {p.to} {amount}
            </p>
            {/* Players have the words and the date; the button's for the host. */}
            {!isDeleted && (isHost || !paid) && (
              <SettlementSettleButton
                // A changed amount (edited game) resets the button to match.
                key={p.pence}
                gameId={gameId}
                playerName={player}
                isAdmin={isHost}
                initialSettled={settled}
              />
            )}
          </div>
          <p className="text-[14.5px] font-medium leading-snug text-[#C9C4B8]">{madeUpOf(p)}</p>
          {paid && (
            <p className="text-[14.5px] font-medium leading-snug text-[#C9C4B8]" title={new Date(tick.settledAt).toLocaleString()}>
              Ticked {when(tick.settledAt)}
              {tick.settledByName ? ` by ${tick.settledByName}` : ""}
            </p>
          )}
        </div>
      </div>
      {staleness.stale && (
        <p className="mt-2 pl-14 text-[15px] font-semibold leading-snug text-[#FFB45C]">
          Settled at {formatCurrency(staleness.paidPence / 100)}, then edited. {staleness.openPence < 0 ? player : host} still owes {staleness.openPence < 0 ? host : player}{" "}
          {formatCurrency(Math.abs(staleness.openPence) / 100)}
        </p>
      )}
      {links.length > 0 && (
        <p className="mt-2.5 flex flex-wrap gap-2 pl-14">
          {links.map(({ provider, href }) => (
            <a
              key={provider}
              href={href}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex min-h-11 items-center rounded-full border border-white/25 px-3.5 text-[15px] font-semibold text-white transition-colors hover:bg-white/[0.06]"
            >
              Pay with {PROVIDER_LABEL[provider]}
            </a>
          ))}
        </p>
      )}
    </li>
  );
}
