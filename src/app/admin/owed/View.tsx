// Hosts only: everyone who owes the host, across every unsettled night, with
// one tap to tick off somebody who's paid for the lot. It reads the same ledger
// as the balances on Home and Me, and ticks through the same admin-only route
// as a night's own Payments tab. The app never moves money.

import { drawForGroup } from "@/lib/groups/settings-db";
import BackLink from "@/components/BackLink";
import OwedBoard from "@/components/OwedBoard";
import Row from "@/components/vault/Row";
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
    <main className="flex-1 bg-[#070909] text-white md:min-h-0 md:overflow-auto">
      <div className="mx-auto w-full max-w-[520px] px-5 pb-12 pt-3">
        <BackLink fallbackHref="/admin" fallbackLabel="Host tools" className="mb-3" />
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
          <div className="mt-6">
            <Row icon="trophy" title={toWinners.every((b) => isMe(b.banker)) ? "You owe winners" : "Winners are still owed"} detail="See who, and pay them" end={formatMoneyPence(toWinnersPence)} tone="wait" href="/admin/payouts" />
          </div>
        )}
      </div>
    </main>
  );
}
