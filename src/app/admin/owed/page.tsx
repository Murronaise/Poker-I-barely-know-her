// Hosts only: everyone who owes the host, across every unsettled night, with
// one tap to tick off somebody who's paid for the lot. It reads the same ledger
// as the balances on Home and Me, and ticks through the same admin-only route
// as a night's own Payments tab. The app never moves money.

import type { Metadata } from "next";
import Link from "@/lib/groups/nav";
import { redirect } from "next/navigation";
import { ChevronRight } from "lucide-react";
import BackLink from "@/components/BackLink";
import OwedBoard from "@/components/OwedBoard";
import { fetchAliasMap } from "@/lib/aliases-db";
import { isAdminDb } from "@/lib/auth";
import { fetchEffectiveGamesOrThrow } from "@/lib/game-store";
import { computeLedger, loadAllSettlements } from "@/lib/ledger";
import { ADMIN_PLAYER } from "@/lib/local-store";
import { formatMoneyPence } from "@/lib/money";
import { SITE_URL } from "@/lib/og";
import { getHandlesFor, loadPaymentHandlesForPlayers } from "@/lib/payment-links";
import { GROUP_ONE } from "@/lib/groups/service";
import { getSharedData } from "@/lib/shared-data";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { whoOwes } from "@/lib/who-owes";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Who owes you | Poker Tracker" };

export default async function OwedPage() {
  const sb = await createSupabaseServerClient();
  const { data: { user } } = await sb.auth.getUser();
  if (!(await isAdminDb(sb, user?.email))) redirect(user ? "/" : "/login?message=login-required&next=/admin/owed");

  const [avatarMap, games, settlements, hostHandles, aliases] = await Promise.all([
    getSharedData(GROUP_ONE).then((d) => d.avatarMap, () => ({}) as Record<string, string>),
    fetchEffectiveGamesOrThrow(sb, true),
    loadAllSettlements(sb, { throwOnError: true }),
    loadPaymentHandlesForPlayers(sb, [ADMIN_PLAYER]),
    fetchAliasMap(sb),
  ]);
  const { debtors, youOwePence } = whoOwes(computeLedger(games, settlements), aliases);

  return (
    <main className="relative flex-1 bg-[radial-gradient(circle_at_top,_rgba(57,255,20,0.06)_0%,_rgba(14,17,23,1)_60%)] px-4 py-5 text-[#FAFAFA] md:min-h-0 md:overflow-auto md:px-6 xl:px-12">
      <div className="mx-auto max-w-3xl">
        <BackLink fallbackHref="/admin" fallbackLabel="Admin" className="mb-6" />
        <OwedBoard debtors={debtors} avatarMap={avatarMap} handles={getHandlesFor(hostHandles, ADMIN_PLAYER)} mePage={`${SITE_URL}/account`} />
        {youOwePence > 0 && (
          <Link
            href="/admin/payouts"
            className="mt-4 flex min-h-14 items-center gap-3 rounded-2xl border border-white/10 bg-white/5 px-4 py-3 text-[15px] font-bold transition-colors hover:border-[#39FF14]/40"
          >
            <span className="min-w-0 flex-1">
              You owe winners <span className="tabular-nums text-red-400">{formatMoneyPence(youOwePence)}</span>
            </span>
            <ChevronRight size={18} className="shrink-0 text-white/55" aria-hidden="true" />
          </Link>
        )}
      </div>
    </main>
  );
}
