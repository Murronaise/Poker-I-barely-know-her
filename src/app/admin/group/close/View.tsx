// The host only: closing the group for good, a week from now. Not Toby's own.

import { notFound, redirect } from "next/navigation";
import CloseGroup from "@/components/groups/CloseGroup";
import { WARN } from "@/components/groups/GroupCard";
import PageFrame from "@/components/groups/PageFrame";
import { fetchEffectiveGamesOrThrow } from "@/lib/game-store";
import { hostPage, pageIn } from "@/lib/groups/page";
import { peopleIn } from "@/lib/groups/people-db";
import { GROUP_ONE } from "@/lib/groups/service";
import { drawForGroup } from "@/lib/groups/settings-db";
import { whoPlays } from "@/lib/groups/words";
import { ledgersByBanker, loadAllSettlements, moneyTotals } from "@/lib/ledger";
import { formatMoneyPence } from "@/lib/money";

const WEEK = 7 * 86_400_000;

export default async function View({ groupId }: { groupId: string }) {
  await drawForGroup(groupId);
  if (groupId === GROUP_ONE) notFound();
  const { sb, role } = await hostPage(groupId, "/admin/group/close");
  if (role !== "host") redirect(await pageIn(groupId, "/admin/group"));
  const [{ group, closes }, games, settlements] = await Promise.all([peopleIn(groupId), fetchEffectiveGamesOrThrow(sb, true), loadAllSettlements(sb, { throwOnError: true })]);
  // It's closing already: the notice at the top of the group has the undo.
  if (closes) redirect(await pageIn(groupId, "/"));
  const ledgers = ledgersByBanker(games, settlements);
  const { inPence, outPence } = moneyTotals(ledgers);
  const debts = ledgers.flatMap(({ banker, ledger }) => {
    const all = [...ledger.values()];
    const owe = all.filter((e) => e.outstandingPence < 0).map((e) => e.displayName), owed = all.filter((e) => e.outstandingPence > 0).map((e) => e.displayName);
    return [...(owe.length ? [`${whoPlays(owe)} ${owe.length === 1 ? "owes" : "owe"} ${banker}.`] : []), ...(owed.length ? [`${banker} owes ${whoPlays(owed)}.`] : [])];
  });
  const day = new Date(new Date().getTime() + WEEK).toLocaleDateString("en-GB", { day: "numeric", month: "long", timeZone: "Europe/London" });
  const nights = games.length === 0 ? "" : `${games.length} ${games.length === 1 ? "night" : "nights"}, `;
  return (
    <PageFrame back={["/admin/group", "Group settings"]} title={`Close ${group.name}?`} lead={`Everything in it goes: ${nights}the photos, the votes and what's owed.`}>
      {debts.length > 0 && (
        <div className={`${WARN} mt-3.5`}>
          <p className="text-base font-extrabold text-[#fde68a]">{formatMoneyPence(inPence + outPence)} is still unpaid</p>
          <p className="text-[15px] leading-snug text-white/75">{debts.join(" ")} Nobody will be able to look it up.</p>
        </div>
      )}
      <CloseGroup name={group.name} day={day} />
    </PageFrame>
  );
}
