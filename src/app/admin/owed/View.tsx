// Hosts only: everyone who owes the host, across every unsettled night, with
// one tap to tick off somebody who's paid for the lot. It reads the same ledger
// as the balances on Home and Me, and ticks through the same admin-only route
// as a night's own Payments tab. The app never moves money.

import { drawForGroup } from "@/lib/groups/settings-db";
import Link from "@/lib/groups/nav";
import { ChevronRight } from "@/components/icons";
import BackLink from "@/components/BackLink";
import OwedBoard from "@/components/OwedBoard";
import { fetchAliasMap } from "@/lib/aliases-db";
import { fetchEffectiveGamesOrThrow } from "@/lib/game-store";
import { ledgersByBanker, loadAllSettlements } from "@/lib/ledger";
import { formatMoneyPence } from "@/lib/money";
import { SITE_URL } from "@/lib/og";
import { getHandlesFor, loadPaymentHandlesForPlayers } from "@/lib/payment-links";
import { getSharedData } from "@/lib/shared-data";
import { whoOwes } from "@/lib/who-owes";
import { hostPage } from "@/lib/groups/page";

export default async function View({ groupId }: { groupId: string }) {
  await drawForGroup(groupId);
  const { sb, name: me } = await hostPage(groupId, "/admin/owed");

  const [avatarMap, games, settlements, aliases] = await Promise.all([
    getSharedData(groupId).then((d) => d.avatarMap, () => ({}) as Record<string, string>),
    fetchEffectiveGamesOrThrow(sb, true),
    loadAllSettlements(sb, { throwOnError: true }),
    fetchAliasMap(sb),
  ]);
  // Whoever holds the money now, then anybody who used to and is still owed.
  const all = ledgersByBanker(games, settlements).map(({ banker, ledger }) => ({ banker, ...whoOwes(ledger, aliases) }));
  const owing = all.filter((b) => b.debtors.length > 0);
  const boards = owing.length > 0 ? owing : all.slice(0, 1);
  const handles = await loadPaymentHandlesForPlayers(sb, boards.map((b) => b.banker));
  const isMe = (banker: string) => banker.toLowerCase() === me.toLowerCase();
  const toWinners = all.filter((b) => b.youOwePence > 0);
  const toWinnersPence = toWinners.reduce((sum, b) => sum + b.youOwePence, 0);

  return (
    <main className="relative flex-1 bg-[radial-gradient(circle_at_top,_rgba(57,255,20,0.06)_0%,_rgba(7,9,9,1)_60%)] px-4 py-5 text-[#FBF2E0] md:min-h-0 md:overflow-auto md:px-6 xl:px-12">
      <div className="mx-auto max-w-3xl">
        <BackLink fallbackHref="/admin" fallbackLabel="Admin" className="mb-6" />
        {boards.map((b, i) => (
          <OwedBoard
            key={b.banker}
            to={isMe(b.banker) ? null : b.banker}
            first={i === 0}
            debtors={b.debtors}
            avatarMap={avatarMap}
            handles={getHandlesFor(handles, b.banker)}
            mePage={`${SITE_URL}/account`}
          />
        ))}
        {toWinnersPence > 0 && (
          <Link
            href="/admin/payouts"
            className="mt-4 flex min-h-14 items-center gap-3 rounded-2xl border border-white/10 bg-white/5 px-4 py-3 text-[15px] font-bold transition-colors hover:border-[#7DFF62]/40"
          >
            <span className="min-w-0 flex-1">
              {toWinners.every((b) => isMe(b.banker)) ? "You owe winners" : "Winners are still owed"} <span className="tabular-nums text-red-400">{formatMoneyPence(toWinnersPence)}</span>
            </span>
            <ChevronRight size={18} className="shrink-0 text-white/55" aria-hidden="true" />
          </Link>
        )}
      </div>
    </main>
  );
}
