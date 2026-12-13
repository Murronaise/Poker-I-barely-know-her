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
// only needs the account's userId to feed the hook, so it resolves that much
// itself (same getSignedInUser() call useMyPlayerName makes internally).

import { useEffect, useState } from "react";
import Link from "next/link";
import { ChevronRight } from "lucide-react";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";
import { getSignedInUser } from "@/lib/supabase/current-user";
import { useMyBalance } from "@/lib/use-my-balance";
import { formatMoneyPence } from "@/lib/money";

export default function BalanceChip() {
  const [userId, setUserId] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    const sb = createSupabaseBrowserClient();
    void getSignedInUser(sb).then((me) => {
      if (!cancelled) setUserId(me?.id ?? null);
    });
    return () => { cancelled = true; };
  }, []);

  const { loading, loadFailed, square, owes, total, isHost, hostName } = useMyBalance(userId);

  if (loading || loadFailed || square || isHost) return null;

  const amount = formatMoneyPence(Math.abs(total));
  const label = owes ? `You owe ${hostName} ${amount}` : `${hostName} owes you ${amount}`;

  return (
    <Link
      href="/account#balance"
      aria-label={`${label}. View balance.`}
      className={`flex items-center justify-between gap-2 rounded-xl px-4 py-3 border backdrop-blur-xl transition-colors ${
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
}
