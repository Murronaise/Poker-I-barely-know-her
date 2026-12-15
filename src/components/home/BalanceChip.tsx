"use client";

// Home-dashboard balance chip (backlog E4): a slim "You owe X" / "X owes you"
// pill linking straight to the Account page's balance card, so a player
// doesn't have to open Me and scroll past two cards to see what they owe.
//
// Same ledger computation as AccountBalance.tsx, via the shared useMyBalance
// hook (src/lib/use-my-balance.ts). Renders nothing while loading, on a
// failed load, or when square — matching AccountBalance's own "all square"
// behaviour, per the approved mockup
// (https://claude.ai/artifact/C6w1HtzCcEDse9CJCcwBD8).
//
// Dashboard.tsx already gates this behind its own signed-in-and-linked check
// (`myPlayerName`, shared with MyStatsStrip/GameAlertsCard) — this component
// only needs the account's userId to feed the hook, which it now reads from
// the shared SignedInUserContext (resolved once for the whole Home page)
// instead of calling getSignedInUser() itself.

import { useState } from "react";
import Link from "next/link";
import { ChevronRight, BellOff } from "lucide-react";
import { isSnoozed, loadSnoozedUntil, saveSnoozedUntil, tomorrowStart } from "@/lib/owe-chip-snooze";
import { useMyBalance } from "@/lib/use-my-balance";
import { formatMoneyPence } from "@/lib/money";
import { useSignedInUserCtx } from "./SignedInUserContext";

export default function BalanceChip() {
  const { user } = useSignedInUserCtx();
  const { loading, loadFailed, square, owes, total, isHost, hostName } = useMyBalance(user?.id ?? null);

  // "Remind me tomorrow" (owe chip only). The chip only renders after the
  // client-side balance load, so reading localStorage during render is safe.
  const userId = user?.id ?? null;
  const [, rerender] = useState(0);

  if (loading || loadFailed || square || isHost) return null;
  if (owes && userId && isSnoozed(loadSnoozedUntil(userId))) return null;

  const amount = formatMoneyPence(Math.abs(total));
  const label = owes ? `You owe ${hostName} ${amount}` : `${hostName} owes you ${amount}`;

  const snooze = () => {
    const until = tomorrowStart();
    if (userId) saveSnoozedUntil(userId, until);
    rerender((n) => n + 1);
  };

  const chip = (
    <Link
      href="/account#balance"
      aria-label={`${label}. View balance.`}
      className={`flex flex-1 min-w-0 items-center justify-between gap-2 rounded-xl px-4 py-3 border backdrop-blur-xl transition-colors ${
        owes
          ? "bg-red-400/[0.06] border-red-400/30 hover:border-red-400/50"
          : "bg-[#39FF14]/[0.06] border-[#39FF14]/30 hover:border-[#39FF14]/50"
      }`}
    >
      <span className={`text-sm font-bold truncate ${owes ? "text-red-300" : "text-[#39FF14]"}`}>
        {owes ? (
          <>You owe {hostName} <span className="tabular-nums">{amount}</span></>
        ) : (
          <>{hostName} owes you <span className="tabular-nums">{amount}</span></>
        )}
      </span>
      <ChevronRight
        size={16}
        className={`shrink-0 ${owes ? "text-red-400" : "text-[#39FF14]"}`}
        aria-hidden="true"
      />
    </Link>
  );

  if (!owes) return chip;

  return (
    <div className="flex items-stretch gap-2">
      {chip}
      <button
        type="button"
        onClick={snooze}
        aria-label="Remind me tomorrow"
        title="Remind me tomorrow"
        className="shrink-0 min-w-11 inline-flex items-center justify-center gap-1.5 rounded-xl px-3 border border-white/10 bg-white/5 text-white/60 hover:text-white hover:border-white/30 transition-colors"
      >
        <BellOff size={15} aria-hidden="true" />
        <span className="text-xs font-bold hidden sm:inline">Tomorrow</span>
      </button>
    </div>
  );
}
