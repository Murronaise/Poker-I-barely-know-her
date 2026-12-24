"use client";

// Pay-winners list. One card per winner: total still owed, a "Pay with
// PayPal" button pre-filled with that total, and one row per game with
// "Mark paid". The app only opens PayPal; the host pays there, then marks it.

import { useMemo, useState } from "react";
import Link from "next/link";
import { Check, ExternalLink, Info, Loader2, PartyPopper, Scale } from "lucide-react";
import { toast } from "sonner";
import PlayerAvatar from "@/components/PlayerAvatar";
import { DrawnCheck, PAID_MOMENT_MS, PaidBurst, PaidRowGlow } from "@/components/PaidMoment";
import {
  buildPaymentLink,
  normaliseHandle,
  PROVIDER_LABEL,
  type PaymentHandles,
  type PaymentProvider,
} from "@/lib/payment-links";
import { notifyGameSettled } from "@/lib/settlements-db";
import { getLiveGameIdIfFresh } from "@/lib/live-game-store";
import { formatCurrency } from "@/lib/format";
import { planPayoutNetting, type NettingDebt } from "@/lib/payout-netting";

export type PayoutItem = {
  gameId: string;
  gameLabel: string;
  playerName: string;
  pence: number;
  paid: boolean;
};

type Props = {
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

const itemKey = (i: PayoutItem) => `${i.gameId}:${i.playerName.toLowerCase()}`;

export default function PayoutsBoard({ items, avatarMap, handles, debts, scopeGameId, singleGame, allGamesHref }: Props) {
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

  const markPaid = async (item: PayoutItem): Promise<boolean> => {
    const k = itemKey(item);
    if (paid.has(k) || busy.has(k)) return true;
    setBusy((s) => new Set(s).add(k));
    try {
      const res = await fetch("/api/payments/payouts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ gameId: item.gameId, playerName: item.playerName }),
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
      toast.error(err instanceof Error ? err.message : "Couldn't mark as paid.");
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
      const res = await fetch("/api/payments/payouts/settle-difference", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          playerName,
          expectedNetPence,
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
          ? `${playerName} settled: you pay ${formatCurrency((body.netPence ?? 0) / 100)}.`
          : `${playerName} settled: the amounts cancel out.`,
      );
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Couldn't settle the difference.");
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
      <div className="bg-white/5 backdrop-blur-xl border border-white/10 rounded-2xl overflow-hidden animate-fade-up">
        <div className="flex items-center justify-between gap-3 border-b border-white/10 bg-black/30 px-4 py-2.5">
          <span className="font-mono text-xs font-bold uppercase tracking-[0.12em] text-white/55">Paid out so far</span>
          <span className="font-mono text-xs font-bold uppercase tracking-[0.12em] text-[#39FF14]/80">Clear</span>
        </div>
        <div className="p-8 text-center">
          <PartyPopper className="mx-auto text-[#39FF14] mb-3" size={28} aria-hidden="true" />
          <p className="text-lg font-black uppercase">No winners to pay</p>
          <p className="text-sm text-white/60 mt-1">
            {singleGame ? "Nobody finished up on this game." : "Every winner has been paid."}
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-4">
      {/* Progress */}
      <div className="bg-white/5 backdrop-blur-xl border border-white/10 rounded-2xl overflow-hidden animate-fade-up">
        <div className="flex items-center justify-between gap-3 border-b border-white/10 bg-black/30 px-4 py-2.5">
          <span className="font-mono text-xs font-bold uppercase tracking-[0.12em] text-white/55">Paid out so far</span>
          <span className="font-mono text-xs font-bold tabular-nums text-[#39FF14]/80">{pct}% marked paid</span>
        </div>
        <div className="p-4 md:p-5">
        <div className="flex items-baseline justify-between gap-3 flex-wrap">
          <p className="text-xl md:text-2xl font-black" aria-live="polite">
            <span className="text-[#39FF14] tabular-nums">{paidCount}</span>
            <span className="text-white/60"> of </span>
            <span className="tabular-nums">{total}</span>
            <span className="text-white/60"> paid</span>
          </p>
          <p className="text-sm text-white/60 tabular-nums">
            {formatCurrency(paidPence / 100)} of {formatCurrency(totalPence / 100)}
          </p>
        </div>
        <div
          className="mt-3 h-2 rounded-full bg-black/40 border border-white/5 overflow-hidden"
          role="progressbar"
          aria-valuemin={0}
          aria-valuemax={total}
          aria-valuenow={paidCount}
          aria-label="Payouts marked paid"
        >
          <div
            className="h-full bg-[#39FF14] shadow-[0_0_12px_rgba(57,255,20,0.6)] transition-[width] duration-500"
            style={{ width: `${pct}%` }}
          />
        </div>
        {/* Trust disclosure: kept boxed and readable, not faded into the
            background, because it's the guarantee that nothing here moves money. */}
        <p className="text-xs text-white/60 mt-4 flex items-start gap-1.5 rounded-lg border border-white/10 bg-black/30 px-3 py-2">
          <Info size={12} className="shrink-0 mt-0.5 text-[#39FF14]/80" aria-hidden="true" />
          <span>
            The app doesn&apos;t send money. &ldquo;Pay with PayPal&rdquo; opens PayPal with the amount filled in; pay there, then come back and tap &ldquo;Mark paid&rdquo;.
          </span>
        </p>
        {allGamesHref && (
          <Link href={allGamesHref} className="inline-block text-xs font-bold text-cyan-400 hover:text-cyan-300 mt-2">
            See winners across all unsettled games →
          </Link>
        )}
        </div>
      </div>

      {groups.map((g, gi) => {
        const k = g.name.toLowerCase();
        const h = handles[k];
        const unpaid = g.items.filter((i) => !paid.has(itemKey(i)));
        const unpaidPence = unpaid.reduce((n, i) => n + i.pence, 0);
        const allPaid = unpaid.length === 0;
        const paypalHref = unpaidPence > 0 ? buildPaymentLink("paypal", h?.paypal ?? null, unpaidPence) : null;
        const others = (["monzo"] as PaymentProvider[]).filter((p) => normaliseHandle(h?.[p]));
        const groupBusy = g.items.some((i) => busy.has(itemKey(i))) || netBusy.has(k);
        // B11: what they still owe you from other games, and what cancelling
        // those against this payout would leave you paying.
        const openDebts = (debts[k] ?? []).filter((d) => !offsetDone.has(`${d.gameId}:${k}`));
        const plan = !allPaid && openDebts.length > 0 ? planPayoutNetting(unpaidPence, openDebts) : null;
        const netHref = plan && plan.netPence > 0 ? buildPaymentLink("paypal", h?.paypal ?? null, plan.netPence) : null;
        const dateList = (ds: NettingDebt[]) => ds.map((d) => d.date).join(", ");
        return (
          <section
            key={k}
            style={{ animationDelay: `${Math.min(gi, 8) * 50}ms` }}
            className={`relative overflow-hidden animate-fade-up bg-white/5 backdrop-blur-xl border rounded-2xl p-4 md:p-5 transition-[border-color,box-shadow] ${
              allPaid
                ? "border-[#39FF14]/30"
                : "border-white/10 hover:border-[#39FF14]/40 hover:shadow-[0_0_20px_rgba(57,255,20,0.12)]"
            }`}
          >
            {/* Status rail: lit green once everything to this winner is marked paid. */}
            <span
              aria-hidden="true"
              className={`absolute inset-y-4 left-0 w-0.5 rounded-full transition-colors ${
                allPaid ? "bg-[#39FF14] shadow-[0_0_8px_rgba(57,255,20,0.8)]" : "bg-white/15"
              }`}
            />
            <div className="flex items-center gap-3">
              <PlayerAvatar name={g.name} avatarUrl={avatarMap[g.name]} size={40} className="rounded-full border border-white/10 shrink-0" />
              <div className="flex-1 min-w-0">
                <p className="text-base md:text-lg font-black truncate">{g.name}</p>
                <p className="text-xs text-white/55">
                  {g.items.length} game{g.items.length === 1 ? "" : "s"}
                </p>
              </div>
              {allPaid ? (
                <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-black tracking-widest uppercase text-[#39FF14] bg-[#39FF14]/10 border border-[#39FF14]/30">
                  <Check size={12} aria-hidden="true" /> Paid
                </span>
              ) : (
                <p className="text-xl md:text-2xl font-black text-[#39FF14] tabular-nums shrink-0">
                  {formatCurrency(unpaidPence / 100)}
                </p>
              )}
            </div>

            {!allPaid && (
              <div className="mt-3 flex items-center gap-2 flex-wrap">
                {paypalHref ? (
                  <a
                    href={paypalHref}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 px-4 py-2.5 min-h-11 rounded-lg text-sm font-black tracking-wide uppercase border bg-blue-600/20 border-blue-500/50 text-blue-300 hover:bg-blue-600/30 hover:border-blue-400 hover:text-blue-200 shadow-[0_0_14px_rgba(59,130,246,0.18)] transition-colors"
                  >
                    Pay {formatCurrency(unpaidPence / 100)} with PayPal
                    <ExternalLink size={14} aria-hidden="true" />
                  </a>
                ) : (
                  <p className="text-xs text-amber-300 bg-amber-400/10 border border-amber-400/30 rounded-lg px-3 py-2 flex items-start gap-1.5">
                    <Info size={12} className="shrink-0 mt-0.5" aria-hidden="true" />
                    <span>
                      No PayPal link for {g.name} yet. Ask them to open <strong>Me → Getting paid</strong>{" "}
                      and add their PayPal.me username (the bit after paypal.me/).
                    </span>
                  </p>
                )}
                {others.map((p) => {
                  const href = buildPaymentLink(p, h?.[p] ?? null, unpaidPence);
                  if (!href) return null;
                  return (
                    <a
                      key={p}
                      href={href}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center px-2.5 py-1.5 rounded-md text-xs font-black tracking-widest uppercase border bg-white/5 border-white/15 text-white/70 hover:bg-white/10 hover:text-white transition-colors"
                    >
                      {PROVIDER_LABEL[p]}
                    </a>
                  );
                })}
                {unpaid.length > 1 && (
                  <button
                    type="button"
                    onClick={() => markAll(unpaid)}
                    disabled={groupBusy}
                    className="ml-auto inline-flex items-center gap-1.5 px-3 py-2 min-h-11 rounded-lg text-xs font-black tracking-widest uppercase border text-[#39FF14] bg-[#39FF14]/10 border-[#39FF14]/40 hover:bg-[#39FF14]/20 disabled:opacity-60 transition-colors"
                  >
                    {groupBusy ? <Loader2 size={12} className="animate-spin" /> : <Check size={12} />}
                    Mark all paid
                  </button>
                )}
              </div>
            )}

            {plan && (plan.offsets.length > 0 || plan.skipped.length > 0) && (
              <div className="mt-3 flex flex-col gap-2">
                {plan.offsets.length > 0 && (
                  <div className="rounded-xl border border-cyan-400/30 bg-cyan-400/10 p-3">
                    <p className="text-sm text-cyan-100 flex items-start gap-1.5">
                      <Scale size={14} className="shrink-0 mt-0.5" aria-hidden="true" />
                      <span>
                        {g.name} owes you <strong>{formatCurrency(plan.offsetPence / 100)}</strong> from{" "}
                        {dateList(plan.offsets)}. Settle the difference and you pay{" "}
                        <strong>{plan.netPence > 0 ? formatCurrency(plan.netPence / 100) : "nothing"}</strong>{" "}
                        instead of {formatCurrency(plan.grossPence / 100)}.
                      </span>
                    </p>
                    <div className="mt-2.5 flex items-center gap-2 flex-wrap">
                      {netHref && (
                        <a
                          href={netHref}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1.5 px-3 py-2 min-h-11 rounded-lg text-xs font-black tracking-wide uppercase border bg-blue-600/20 border-blue-500/50 text-blue-300 hover:bg-blue-600/30 hover:text-blue-200 transition-colors"
                        >
                          Pay {formatCurrency(plan.netPence / 100)} with PayPal
                          <ExternalLink size={12} aria-hidden="true" />
                        </a>
                      )}
                      <button
                        type="button"
                        onClick={() => settleDifference(g.name, plan.netPence)}
                        disabled={groupBusy}
                        className="inline-flex items-center gap-1.5 px-3 py-2 min-h-11 rounded-lg text-xs font-black tracking-widest uppercase border text-cyan-200 bg-cyan-400/10 border-cyan-400/50 hover:bg-cyan-400/20 disabled:opacity-60 transition-colors"
                      >
                        {netBusy.has(k) ? <Loader2 size={12} className="animate-spin" /> : <Scale size={12} />}
                        Settle the difference
                      </button>
                    </div>
                    <p className="text-xs text-cyan-100/60 mt-2">
                      Pay in PayPal first, then tap this. It marks their winnings as paid and the{" "}
                      {plan.offsets.length === 1 ? "game they owed on" : "games they owed on"} as settled, in one go.
                    </p>
                  </div>
                )}
                {plan.skipped.length > 0 && (
                  <p className="text-xs text-amber-300 bg-amber-400/10 border border-amber-400/30 rounded-lg px-3 py-2 flex items-start gap-1.5">
                    <Info size={12} className="shrink-0 mt-0.5" aria-hidden="true" />
                    <span>
                      {g.name} also owes you {formatCurrency(plan.skipped.reduce((n, d) => n + d.owedPence, 0) / 100)} from{" "}
                      {dateList(plan.skipped)}, which is too big to cancel against this payout (a game can&apos;t be
                      settled in part), so it stays open to collect separately.
                    </span>
                  </p>
                )}
              </div>
            )}

            <p className="mt-4 mb-1.5 flex items-center gap-3 font-mono text-xs font-bold uppercase tracking-[0.12em] text-white/50">
              <span>Night by night</span>
              <span className="h-px flex-1 bg-gradient-to-r from-[#39FF14]/25 to-transparent" aria-hidden="true" />
            </p>
            <ul className="flex flex-col gap-1.5">
              {g.items.map((i) => {
                const ik = itemKey(i);
                const isPaid = paid.has(ik);
                const isBusy = busy.has(ik);
                const celebrating = justPaid.has(ik);
                return (
                  <li
                    key={ik}
                    className="relative flex items-center justify-between gap-3 bg-black/30 border border-white/5 rounded-xl px-3 py-2"
                  >
                    {celebrating && <PaidRowGlow />}
                    <Link
                      href={`/games/history/${encodeURIComponent(i.gameId)}`}
                      className="text-sm text-white/70 hover:text-[#39FF14] truncate min-w-0 transition-colors"
                    >
                      {i.gameLabel}
                    </Link>
                    <div className="flex items-center gap-2 shrink-0">
                      <span className={`text-sm font-black tabular-nums ${isPaid ? "text-white/55 line-through" : "text-[#39FF14]"}`}>
                        {formatCurrency(i.pence / 100)}
                      </span>
                      {isPaid ? (
                        <span className="relative inline-flex items-center gap-1 px-2 py-1 rounded-md text-xs font-black tracking-widest uppercase text-[#39FF14] bg-[#39FF14]/10 border border-[#39FF14]/30">
                          {celebrating ? <DrawnCheck size={10} /> : <Check size={10} aria-hidden="true" />} Paid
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
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 min-h-9 rounded-md text-xs font-black tracking-widest uppercase border text-[#39FF14]/90 bg-[#39FF14]/5 border-[#39FF14]/30 hover:text-[#39FF14] hover:border-[#39FF14]/60 hover:bg-[#39FF14]/15 hover:shadow-[0_0_12px_rgba(57,255,20,0.25)] disabled:opacity-60 transition-[color,background-color,border-color,box-shadow]"
                        >
                          {isBusy ? <Loader2 size={10} className="animate-spin" /> : <Check size={10} />}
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
