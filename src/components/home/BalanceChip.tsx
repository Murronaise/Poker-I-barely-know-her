"use client";

// Home-dashboard balance chip (backlog E4): a slim "You owe X" / "X owes you"
// pill linking straight to the Account page's balance card, so a player
// doesn't have to open Me and scroll past two cards to see what they owe.
//
// Same ledger computation as AccountBalance.tsx, via the shared useMyBalance
// hook (src/lib/use-my-balance.ts). Renders nothing while loading, on a
// failed load, or when square — matching AccountBalance's own "all square"
// behaviour, per the approved mockup
// (https://claude.ai/artifact/C6w1HtzCcEDse9CJCcwBD8). When you come back to
// Home a grey box keeps its space until the figure's been worked out again.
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
import { useRemembered } from "@/lib/use-remembered";
import { Skeleton } from "@/components/Skeleton";
import { formatMoneyPence } from "@/lib/money";
import { useSignedInUserCtx } from "./SignedInUserContext";
import { CONSOLE_PANEL, ConsoleRail, ConsoleTag } from "./console-kit";

export default function BalanceChip() {
  const { user } = useSignedInUserCtx();
  const { loading, loadFailed, square, owes, total, isHost, hostName } = useMyBalance(user?.id ?? null);

  // "Remind me tomorrow" (owe chip only). The chip only renders after the
  // client-side balance load, so reading localStorage during render is safe.
  const userId = user?.id ?? null;
  const [, rerender] = useState(0);

  const showing =
    !loading && !loadFailed && !square && !isHost &&
    !(owes && userId && isSnoozed(loadSnoozedUntil(userId)));

  // Remembers that it was here, never the figure: that may have been paid since.
  const [wasShowing, setWasShowing] = useRemembered("balance chip", false);
  if (!loading && wasShowing !== showing) setWasShowing(showing);

  if (loading && wasShowing) return <Skeleton className="h-[calc(3rem+2px)] sm:h-[calc(2.75rem+2px)] rounded-2xl" />;
  if (!showing) return null;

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
      className={`group ${CONSOLE_PANEL} flex flex-1 min-w-0 items-center gap-3 pl-4 pr-3 py-3 transition-all ${
        owes
          ? "bg-red-400/[0.06] border-red-400/30 hover:border-red-400/50 hover:shadow-[0_0_18px_rgba(239,68,68,0.2)]"
          : "bg-[#39FF14]/[0.06] border-[#39FF14]/30 hover:border-[#39FF14]/50 hover:shadow-[0_0_18px_rgba(57,255,20,0.2)]"
      }`}
    >
      <ConsoleRail tone={owes ? "red" : "green"} />
      {/* Phones: the words and the figure need the room more than the tag does. */}
      <span className="hidden sm:flex shrink-0 items-center gap-3">
        <ConsoleTag tone={owes ? "red" : "green"}>Ledger</ConsoleTag>
        <span aria-hidden="true" className="h-4 w-px bg-white/15" />
      </span>
      {/* Only the name can shorten; the figure always shows in full. */}
      <span className={`flex-1 min-w-0 flex items-baseline gap-1.5 text-base sm:text-sm font-bold ${owes ? "text-red-300" : "text-[#39FF14]"}`}>
        <span className="truncate">{owes ? `You owe ${hostName}` : `${hostName} owes you`}</span>
        <span className="shrink-0 font-black tabular-nums">{amount}</span>
      </span>
      <ChevronRight
        size={16}
        className={`shrink-0 transition-transform group-hover:translate-x-0.5 ${owes ? "text-red-400" : "text-[#39FF14]"}`}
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
        className="shrink-0 min-w-11 inline-flex items-center justify-center gap-1.5 rounded-2xl px-3 border border-white/10 bg-white/5 backdrop-blur-xl text-white/60 hover:text-white hover:border-white/30 transition-colors"
      >
        <BellOff size={15} aria-hidden="true" />
        <span className="font-mono text-xs font-bold uppercase tracking-widest hidden sm:inline">Tomorrow</span>
      </button>
    </div>
  );
}
