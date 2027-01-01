"use client";

// Pay-winners list. One card per winner: total still owed, a button for each
// way they take money (PayPal, Monzo) with that total filled in, and one row per
// game with "Mark paid". The app only opens the link; the host pays, then marks it.

import { askSite } from "@/lib/groups/ask-site";
import { useMemo, useState } from "react";
import Link from "@/lib/groups/nav";
import { Check, ExternalLink, Loader2, Scale } from "@/components/icons";
import EmptyNote from "@/components/EmptyNote";
import { SMALL, SMALL_GO, WORDS } from "@/components/vault/kit";
import { toast } from "sonner";
import PlayerAvatar from "@/components/PlayerAvatar";
import { DrawnCheck, PAID_MOMENT_MS, PaidBurst, PaidRowGlow } from "@/components/PaidMoment";
import {
  buildPaymentLink,
  PROVIDER_LABEL,
  type PaymentHandles,
  type PaymentProvider,
} from "@/lib/payment-links";
import { notifyGameSettled } from "@/lib/settlements-db";
import { getLiveGameIdIfFresh } from "@/lib/live-game-store";
import { formatCurrency } from "@/lib/format";
import { planPayoutNetting, type NettingDebt } from "@/lib/payout-netting";
import { plainError } from "@/lib/plain-error";

export type PayoutItem = {
  gameId: string;
  gameLabel: string;
  playerName: string;
  pence: number;
  paid: boolean;
};

type Props = {
  /** Who's paying, when it isn't whoever's looking. */
  payer?: string | null;
  /** Who's paying, by name. */
  banker: string;
  avatarMap: Record<string, string>;
  items: PayoutItem[];
  /** Lower-cased roster name → that winner's payment handles. */
  handles: Record<string, PaymentHandles>;
  /**
   * B11: lower-cased roster name → games where that winner still owes the host
   * (oldest first). Used to offer "settle the difference".
   */
  debts: Record<string, NettingDebt[]>;
  /** The one game on screen (single-game view), so the server limits winnings to it. */
  scopeGameId: string | null;
  singleGame: boolean;
  allGamesHref: string | null;
};

/** PayPal first: it's what most of the group use. */
const WAYS: PaymentProvider[] = ["paypal", "monzo"];

const itemKey = (i: PayoutItem) => `${i.gameId}:${i.playerName.toLowerCase()}`;

export default function PayoutsBoard({ payer = null, banker, items, avatarMap, handles, debts, scopeGameId, singleGame, allGamesHref }: Props) {
  const [paid, setPaid] = useState<Set<string>>(
    () => new Set(items.filter((i) => i.paid).map(itemKey)),
  );
  const [busy, setBusy] = useState<Set<string>>(new Set());
  // Rows ticked in the last moment, so only those play the "settled" flourish
  // (never rows that loaded already paid).
  const [justPaid, setJustPaid] = useState<Set<string>>(new Set());
  // B11: debt games already cancelled this visit (`${gameId}:${playerKey}`) and
  // winners with a "settle the difference" request in flight.
  const [offsetDone, setOffsetDone] = useState<Set<string>>(new Set());
  const [netBusy, setNetBusy] = useState<Set<string>>(new Set());

  // Group by winner, biggest total first.
  const groups = useMemo(() => {
    const byName = new Map<string, { name: string; items: PayoutItem[] }>();
    items.forEach((i) => {
      const k = i.playerName.toLowerCase();
      const g = byName.get(k) ?? { name: i.playerName, items: [] };
      g.items.push(i);
      byName.set(k, g);
    });
    return Array.from(byName.values()).sort(
      (a, b) =>
        b.items.reduce((n, i) => n + i.pence, 0) - a.items.reduce((n, i) => n + i.pence, 0),
    );
  }, [items]);

  const total = items.length;
  const paidCount = items.filter((i) => paid.has(itemKey(i))).length;
  const totalPence = items.reduce((n, i) => n + i.pence, 0);
  const paidPence = items.filter((i) => paid.has(itemKey(i))).reduce((n, i) => n + i.pence, 0);
  const pct = total === 0 ? 0 : Math.round((paidCount / total) * 100);

  const celebrate = (keys: string[]) => {
    setJustPaid((s) => new Set([...s, ...keys]));
    setTimeout(() => {
      setJustPaid((s) => {
        const n = new Set(s);
        keys.forEach((k) => n.delete(k));
        return n;
      });
    }, PAID_MOMENT_MS);
  };

  // What the host opened to pay each winner, so the alert says where to look.
  const [openedWith, setOpenedWith] = useState<Record<string, PaymentProvider>>({});
  const payButtons = (playerKey: string, pence: number) =>
    WAYS.map((way) => {
      const href = buildPaymentLink(way, handles[playerKey]?.[way] ?? null, pence);
      return href ? (
        <a
          key={way}
          href={href}
          target="_blank"
          rel="noopener noreferrer"
          onClick={() => setOpenedWith((s) => ({ ...s, [playerKey]: way }))}
          className={SMALL}
        >
          Pay {formatCurrency(pence / 100)} with {PROVIDER_LABEL[way]}
          <ExternalLink size={14} aria-hidden="true" />
        </a>
      ) : null;
    }).filter(Boolean);

  const markPaid = async (item: PayoutItem): Promise<boolean> => {
    const k = itemKey(item);
    if (paid.has(k) || busy.has(k)) return true;
    setBusy((s) => new Set(s).add(k));
    try {
      const res = await askSite("/api/payments/payouts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          gameId: item.gameId,
          playerName: item.playerName,
          via: openedWith[item.playerName.toLowerCase()],
        }),
      });
      const body = (await res.json().catch(() => null)) as
        | { ok: boolean; error?: string; gameFullySettled?: boolean }
        | null;
      if (!res.ok || !body?.ok) throw new Error(body?.error || `Request failed (${res.status})`);
      setPaid((s) => new Set(s).add(k));
      celebrate([k]);
      if (body.gameFullySettled && !getLiveGameIdIfFresh()) notifyGameSettled(item.gameId);
      return true;
    } catch (err) {
      toast.error(plainError(err, "Couldn't mark as paid."));
      return false;
    } finally {
      setBusy((s) => {
        const n = new Set(s);
        n.delete(k);
        return n;
      });
    }
  };

  const settleDifference = async (
    playerName: string,
    expectedNetPence: number,
  ) => {
    const pk = playerName.toLowerCase();
    if (netBusy.has(pk)) return;
    setNetBusy((s) => new Set(s).add(pk));
    try {
      const res = await askSite("/api/payments/payouts/settle-difference", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          playerName,
          expectedNetPence,
          banker,
          via: openedWith[pk],
          ...(scopeGameId ? { gameId: scopeGameId } : {}),
        }),
      });
      const body = (await res.json().catch(() => null)) as
        | {
            ok: boolean;
            error?: string;
            netPence?: number;
            paidGameIds?: string[];
            offsetGameIds?: string[];
            fullySettledGameIds?: string[];
          }
        | null;
      if (!res.ok || !body?.ok) throw new Error(body?.error || `Request failed (${res.status})`);
      setPaid((s) => {
        const n = new Set(s);
        (body.paidGameIds ?? []).forEach((id) => n.add(`${id}:${pk}`));
        return n;
      });
      celebrate((body.paidGameIds ?? []).map((id) => `${id}:${pk}`));
      setOffsetDone((s) => {
        const n = new Set(s);
        (body.offsetGameIds ?? []).forEach((id) => n.add(`${id}:${pk}`));
        return n;
      });
      if (!getLiveGameIdIfFresh()) (body.fullySettledGameIds ?? []).forEach((id) => notifyGameSettled(id));
      toast.success(
        (body.netPence ?? 0) > 0
          ? `${playerName} settled: ${payer ? `${payer} pays` : "you pay"} ${formatCurrency((body.netPence ?? 0) / 100)}.`
          : `${playerName} settled: the amounts cancel out.`,
      );
    } catch (err) {
      toast.error(plainError(err, "Couldn't settle the difference."));
    } finally {
      setNetBusy((s) => {
        const n = new Set(s);
        n.delete(pk);
        return n;
      });
    }
  };

  const markAll = async (group: PayoutItem[]) => {
    for (const item of group) {
      if (!(await markPaid(item))) return;
    }
    toast.success(`${group[0].playerName} marked paid.`);
  };

  if (total === 0) {
    return (
      <EmptyNote picture="safe" title="No winners to pay">
        {singleGame ? "Nobody finished up on this night." : "Every winner has been paid."}
      </EmptyNote>
    );
  }

  return (
    <div>
      <div className="border-b border-white/[0.08] pb-4">
        <div className="flex flex-wrap items-baseline justify-between gap-x-3">
          <p className="text-[22px] font-bold tabular-nums" aria-live="polite">{paidCount} of {total} paid</p>
          <p className="text-[15px] tabular-nums text-[#C9C4B8]">{formatCurrency(paidPence / 100)} of {formatCurrency(totalPence / 100)}</p>
        </div>
        <div className="mt-2 h-2.5 overflow-hidden rounded-full bg-black shadow-[inset_0_0_0_1px_#59636B]" role="progressbar" aria-valuemin={0} aria-valuemax={total} aria-valuenow={paidCount} aria-label={`Payouts marked paid, ${pct}%`}>
          <div className="h-full bg-[#7DFF62] transition-[width] duration-500" style={{ width: `${pct}%` }} />
        </div>
        {/* Kept easy to read: it's the promise that nothing here moves money. */}
        <p className="mt-3 text-[15px] leading-snug text-[#C9C4B8]">
          The app doesn&apos;t send money. The Pay buttons open PayPal or Monzo with the amount filled in. Pay there, then come back and tap Mark paid.
        </p>
        {allGamesHref && <Link href={allGamesHref} className={WORDS}>See every winner still to be paid</Link>}
      </div>

      {groups.map((g) => {
        const k = g.name.toLowerCase();
        const unpaid = g.items.filter((i) => !paid.has(itemKey(i)));
        const unpaidPence = unpaid.reduce((n, i) => n + i.pence, 0);
        const allPaid = unpaid.length === 0;
        const waysToPay = unpaidPence > 0 ? payButtons(k, unpaidPence) : [];
        const groupBusy = g.items.some((i) => busy.has(itemKey(i))) || netBusy.has(k);
        // B11: what they still owe you from other games, and what cancelling
        // those against this payout would leave you paying.
        const openDebts = (debts[k] ?? []).filter((d) => !offsetDone.has(`${d.gameId}:${k}`));
        const plan = !allPaid && openDebts.length > 0 ? planPayoutNetting(unpaidPence, openDebts) : null;
        const netWays = plan && plan.netPence > 0 ? payButtons(k, plan.netPence) : [];
        const dateList = (ds: NettingDebt[]) => (ds.length > 3 ? `${ds.length} nights` : ds.map((d) => d.date).join(", "));
        return (
          <section key={k} className="border-b border-white/[0.08] py-4">
            <div className="flex items-center gap-3">
              <PlayerAvatar name={g.name} avatarUrl={avatarMap[g.name]} size={48} className="shrink-0 rounded-full border border-white/20" />
              <div className="flex-1 min-w-0">
                <p className="text-[19px] font-bold leading-tight [overflow-wrap:anywhere]">{g.name}</p>
                <p className="text-[15px] text-[#C9C4B8]">
                  {g.items.length} night{g.items.length === 1 ? "" : "s"}
                </p>
              </div>
              {allPaid ? (
                <span className="inline-flex items-center gap-1.5 text-[17px] font-bold text-[#7DFF62]">
                  <Check size={18} aria-hidden="true" /> Paid
                </span>
              ) : (
                <p className="shrink-0 text-[22px] font-bold tabular-nums text-[#FF9F2E]">
                  {formatCurrency(unpaidPence / 100)}
                </p>
              )}
            </div>

            {!allPaid && (
              <div className="mt-3 flex items-center gap-2 flex-wrap">
                {waysToPay.length > 0 ? waysToPay : (
                  <p className="text-[15px] leading-snug text-[#FF9F2E]">
                    <span>
                      {g.name} hasn&apos;t said how to pay them. Ask them to open <strong>Me</strong>, then{" "}
                      <strong>Getting paid</strong>, and add their PayPal or Monzo name.
                    </span>
                  </p>
                )}
                {unpaid.length > 1 && (
                  <button
                    type="button"
                    onClick={() => markAll(unpaid)}
                    disabled={groupBusy}
                    className={SMALL_GO}
                  >
                    {groupBusy ? <Loader2 size={16} className="animate-spin" /> : <Check size={16} />}
                    Mark all paid
                  </button>
                )}
              </div>
            )}

            {plan && (plan.offsets.length > 0 || plan.skipped.length > 0) && (
              <div className="mt-3 flex flex-col gap-2">
                {plan.offsets.length > 0 && (
                  <div className="border-l-2 border-[#93692F] pl-3.5">
                    <p className="flex items-start gap-2.5 text-[15px] leading-snug text-white">
                      <Scale size={22} className="shrink-0" aria-hidden="true" />
                      <span>
                        {g.name} owes {payer ?? "you"} <strong>{formatCurrency(plan.offsetPence / 100)}</strong> from{" "}
                        {dateList(plan.offsets)}. Settle the difference and {payer ? `${payer} pays` : "you pay"}{" "}
                        <strong>{plan.netPence > 0 ? formatCurrency(plan.netPence / 100) : "nothing"}</strong>{" "}
                        instead of {formatCurrency(plan.grossPence / 100)}.
                      </span>
                    </p>
                    <div className="mt-2.5 flex items-center gap-2 flex-wrap">
                      {netWays}
                      <button
                        type="button"
                        onClick={() => settleDifference(g.name, plan.netPence)}
                        disabled={groupBusy}
                        className={SMALL_GO}
                      >
                        {netBusy.has(k) && <Loader2 size={16} className="animate-spin" />}
                        Settle the difference
                      </button>
                    </div>
                    <p className="mt-2 text-[14.5px] leading-snug text-[#C9C4B8]">
                      {netWays.length > 0 ? "Pay first, then tap this. It marks" : "It marks"} their winnings as paid and the{" "}
                      {plan.offsets.length === 1 ? "night they owed on" : "nights they owed on"} as settled, in one go.
                    </p>
                  </div>
                )}
                {plan.skipped.length > 0 && (
                  <p className="text-[15px] leading-snug text-[#FF9F2E]">
                    <span>
                      {g.name} also owes {payer ?? "you"} {formatCurrency(plan.skipped.reduce((n, d) => n + d.owedPence, 0) / 100)} from{" "}
                      {dateList(plan.skipped)}, which is too big to cancel against this payout (a night can&apos;t be
                      settled in part), so it stays open to collect separately.
                    </span>
                  </p>
                )}
              </div>
            )}

            <h3 className="mt-3 text-[15px] font-semibold text-[#E8C98F]">Night by night</h3>
            <ul>
              {g.items.map((i) => {
                const ik = itemKey(i);
                const isPaid = paid.has(ik);
                const isBusy = busy.has(ik);
                const celebrating = justPaid.has(ik);
                return (
                  <li
                    key={ik}
                    className="relative flex min-h-12 flex-wrap items-center justify-between gap-x-3 py-0.5"
                  >
                    {celebrating && <PaidRowGlow />}
                    <Link
                      href={`/games/history/${encodeURIComponent(i.gameId)}`}
                      className="inline-flex min-h-11 min-w-0 flex-1 items-center text-[15px] leading-tight text-white transition-colors hover:text-[#7DFF62]"
                    >
                      {i.gameLabel}
                    </Link>
                    <div className="flex items-center gap-2 shrink-0">
                      <span className={`text-[15px] font-bold tabular-nums ${isPaid ? "text-[#C9C4B8] line-through" : "text-white"}`}>
                        {formatCurrency(i.pence / 100)}
                      </span>
                      {isPaid ? (
                        <span className="relative inline-flex items-center gap-1 text-[15px] font-bold text-[#7DFF62]">
                          {celebrating ? <DrawnCheck size={15} /> : <Check size={15} aria-hidden="true" />} Paid
                          {celebrating && <PaidBurst />}
                        </span>
                      ) : (
                        <button
                          type="button"
                          onClick={async () => {
                            if (await markPaid(i)) toast.success(`${i.playerName} marked paid.`);
                          }}
                          disabled={isBusy}
                          aria-label={`Mark ${formatCurrency(i.pence / 100)} to ${i.playerName} as paid`}
                          className={`${SMALL_GO} !px-3.5`}
                        >
                          {isBusy && <Loader2 size={15} className="animate-spin" />}
                          Mark paid
                        </button>
                      )}
                    </div>
                  </li>
                );
              })}
            </ul>
          </section>
        );
      })}
    </div>
  );
}
