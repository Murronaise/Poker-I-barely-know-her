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
import Link from "@/lib/groups/nav";
import { Brass } from "@/components/icons";
import { ROW, RowEnd, RowWords } from "@/components/vault/Row";
import { isSnoozed, loadSnoozedUntil, saveSnoozedUntil, tomorrowStart } from "@/lib/owe-chip-snooze";
import { useMyBalance, type MyAccount } from "@/lib/use-my-balance";
import { useRemembered } from "@/lib/use-remembered";
import { Skeleton } from "@/components/Skeleton";
import { formatMoneyPence } from "@/lib/money";
import { useSignedInUserCtx } from "./SignedInUserContext";

export default function BalanceChip() {
  const { user } = useSignedInUserCtx();
  const { loading, loadFailed, accounts } = useMyBalance(user?.id ?? null);

  // "Remind me tomorrow" (owe chip only). The chip only renders after the
  // client-side balance load, so reading localStorage during render is safe.
  const userId = user?.id ?? null;
  const [, rerender] = useState(0);

  const snoozed = !loading && !!userId && isSnoozed(loadSnoozedUntil(userId));
  const chips = loading || loadFailed ? [] : accounts.filter((a) => !(a.owes && snoozed));
  const showing = chips.length > 0;

  // Remembers that it was here, never the figure: that may have been paid since.
  const [wasShowing, setWasShowing] = useRemembered("balance chip", false);
  if (!loading && wasShowing !== showing) setWasShowing(showing);

  if (loading && wasShowing) return <Skeleton className="h-[calc(3rem+2px)] sm:h-[calc(2.75rem+2px)] rounded-2xl" />;
  if (!showing) return null;

  const snooze = () => {
    const until = tomorrowStart();
    if (userId) saveSnoozedUntil(userId, until);
    rerender((n) => n + 1);
  };

  if (chips.length === 1) return <Chip account={chips[0]} snooze={snooze} />;
  return <div className="flex flex-col gap-2">{chips.map((a) => <Chip key={a.hostName} account={a} snooze={snooze} />)}</div>;
}

function Chip({ account: { owes, total, hostName }, snooze }: { account: MyAccount; snooze: () => void }) {
  const amount = formatMoneyPence(Math.abs(total));
  const label = owes ? `You owe ${hostName} ${amount}` : `${hostName} owes you ${amount}`;

  return (
    <div className="flex items-center gap-2 border-b border-white/[0.08]">
      <Link href="/account#balance" aria-label={`${label}. View balance.`} className={`${ROW} min-w-0 border-b-0`}>
        <Brass name="money" size={27} />
        <RowWords title={label} detail="See what it's made up of" />
        {!owes && <RowEnd>See it</RowEnd>}
      </Link>
      {owes && (
        <button type="button" onClick={snooze} className="inline-flex min-h-11 shrink-0 items-center text-[15px] font-semibold text-[#FF9F2E]">
          Remind me tomorrow
        </button>
      )}
    </div>
  );
}
