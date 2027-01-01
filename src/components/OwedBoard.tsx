"use client";

import { useState } from "react";
import Link, { useRouter } from "@/lib/groups/nav";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { Check, ChevronRight, MessageCircle } from "@/components/icons";
import { SMALL, SMALL_GO } from "@/components/vault/kit";
import { toast } from "sonner";
import { askToConfirm } from "@/components/ConfirmDialog";
import EmptyNote from "@/components/EmptyNote";
import PlayerAvatar from "@/components/PlayerAvatar";
import { whatsappShareUrl } from "@/lib/calendar-share";
import { getLiveGameIdIfFresh } from "@/lib/live-game-store";
import { formatMoneyPence } from "@/lib/money";
import { activeProviders, buildPaymentLink, type PaymentHandles } from "@/lib/payment-links";
import { notifyGameSettled, togglePlayerSettledDb } from "@/lib/settlements-db";
import { owedMessage, type Debtor } from "@/lib/who-owes";

const nights = (n: number) => `${n} ${n === 1 ? "night" : "nights"}`;

export default function OwedBoard({
  debtors,
  avatarMap,
  handles,
  mePage,
  to = null,
  first = true,
}: {
  debtors: Debtor[];
  avatarMap: Record<string, string>;
  /** Who they owe, when it isn't whoever's looking. */
  to?: string | null;
  /** A second list on the page, for somebody who used to hold the money. */
  first?: boolean;
  /** Whoever they owe's own, so a reminder can go straight to paying. */
  handles: PaymentHandles;
  /** Where the reminder points if the host hasn't added any. Needs a login, so it's second best. */
  mePage: string;
}) {
  const Title = first ? "h1" : "h2";
  const router = useRouter();
  const reduceMotion = !!useReducedMotion();
  /** Nights ticked here, by player: hidden at once, without waiting for the page to be read again. */
  const [ticked, setTicked] = useState<ReadonlySet<string>>(new Set());
  const [saving, setSaving] = useState<{ name: string; done: number; of: number } | null>(null);

  const open = debtors.flatMap((d) => {
    const left = d.nights.filter((n) => !ticked.has(`${n.gameId}:${n.playedAs}`));
    const owes = -left.reduce((sum, n) => sum + n.pence, 0);
    return left.length > 0 ? [{ ...d, nights: left, owesPence: owes }] : [];
  });
  const total = open.reduce((sum, d) => sum + d.owesPence, 0);

  const payLink = (pence: number) => {
    const [provider] = activeProviders(handles);
    return (provider && buildPaymentLink(provider, handles[provider], pence)) || mePage;
  };

  const paid = async (d: Debtor) => {
    if (saving) return;
    const amount = formatMoneyPence(d.owesPence);
    const sure = await askToConfirm({
      title: `${d.name}'s paid ${to ?? "you"} ${amount}?`,
      body:
        d.nights.length === 1
          ? `This ticks off ${d.nights[0].date}. You can untick it on that night's page.`
          : `This ticks off all ${d.nights.length} nights. You can untick any of them on that night's page.`,
      confirmLabel: "They've paid",
      cancelLabel: "Not yet",
    });
    if (!sure) return;
    let done = 0;
    setSaving({ name: d.name, done, of: d.nights.length });
    try {
      // Nights they won go first: if the signal drops partway, what's left is
      // still a debt, so they stay on this list to be finished.
      for (const night of [...d.nights].sort((a, b) => b.pence - a.pence)) {
        await togglePlayerSettledDb(night.gameId, night.playedAs, false);
        done += 1;
        setSaving({ name: d.name, done, of: d.nights.length });
        setTicked((s) => new Set(s).add(`${night.gameId}:${night.playedAs}`));
      }
      // One "Results are in" alert at most, for the newest night this finished:
      // clearing months of debts mustn't set everyone's phone buzzing for each.
      // Owner rule: none during a game.
      const finished = d.nights.findLast((n) => n.lastOne);
      if (finished && !getLiveGameIdIfFresh()) notifyGameSettled(finished.gameId);
      toast.success(`${d.name}'s all paid up`);
    } catch (err) {
      console.error("[owed] tick failed", err);
      toast.error(
        done === 0
          ? "That didn't save. Check your signal and try again."
          : `Only ${done} of ${nights(d.nights.length)} saved. Tap again to finish the rest.`,
      );
    } finally {
      setSaving(null);
      router.refresh();
    }
  };

  return (
    <>
      <header className={first ? "mb-5" : "mb-5 mt-9"}>
        <Title className={`font-bold leading-tight ${first ? "text-[26px]" : "text-[22px]"}`}>Who owes {to ?? "you"}</Title>
        {open.length > 0 && (
          <p className="mt-1.5 text-[17px] text-[#C9C4B8]" aria-live="polite">
            <span className="font-bold tabular-nums text-[#FF9F2E]">{formatMoneyPence(total)}</span> to come from{" "}
            {open.length === 1 ? open[0].name : `${open.length} players`}
          </p>
        )}
      </header>

      {open.length === 0 && (
        <EmptyNote picture="phone" title={`Nobody owes ${to ?? "you"} anything`}>Everyone who lost has paid up.</EmptyNote>
      )}

      <ul>
        <AnimatePresence initial={false}>
          {open.map((d) => {
            const busy = saving?.name === d.name;
            const amount = formatMoneyPence(d.owesPence);
            return (
              <motion.li
                key={d.name}
                exit={reduceMotion ? { opacity: 0 } : { opacity: 0, height: 0, marginTop: 0 }}
                transition={{ duration: 0.3 }}
                className="overflow-hidden border-b border-white/[0.08]"
              >
                <div className="pt-4">
                  <div className="flex items-center gap-3">
                    <PlayerAvatar name={d.name} avatarUrl={avatarMap[d.name]} size={48} className="shrink-0 rounded-full border border-white/20" />
                    <div className="min-w-0 flex-1">
                      <h2 className="text-[19px] font-bold leading-tight [overflow-wrap:anywhere]">{d.name}</h2>
                      <p className="text-[15px] text-[#C9C4B8]">
                        {d.nights.length === 1 ? d.nights[0].date : nights(d.nights.length)}
                      </p>
                    </div>
                    <p className="shrink-0 text-[22px] font-bold tabular-nums text-[#FF9F2E]">{amount}</p>
                  </div>
                  <div className="mt-3 grid grid-cols-2 gap-2.5">
                    <button
                      type="button"
                      disabled={saving !== null}
                      onClick={() => void paid(d)}
                      className={`${SMALL_GO} !px-2`}
                    >
                      <Check size={18} strokeWidth={3} aria-hidden="true" />
                      {busy ? (saving.of > 1 ? `Saving ${saving.done + 1} of ${saving.of}` : "Saving…") : "They've paid"}
                    </button>
                    <a
                      href={whatsappShareUrl(owedMessage(d, amount, payLink(d.owesPence), to))}
                      target="_blank"
                      rel="noopener noreferrer"
                      className={`${SMALL} !px-2`}
                    >
                      <MessageCircle size={17} aria-hidden="true" /> Remind them
                    </a>
                  </div>
                </div>
                <details className="group">
                  <summary className="flex min-h-11 cursor-pointer list-none items-center gap-1.5 text-[15px] font-semibold text-[#C9C4B8] hover:text-white [&::-webkit-details-marker]:hidden">
                    {d.nights.length === 1 ? "See the night" : "See the nights"}
                    <ChevronRight size={15} className="transition-transform group-open:rotate-90" aria-hidden="true" />
                  </summary>
                  <ul className="pb-3 pl-4">
                    {d.nights.map((n) => (
                      <li key={`${n.gameId}:${n.playedAs}`}>
                        <Link
                          href={`/games/history/${encodeURIComponent(n.gameId)}?tab=payments`}
                          className="flex min-h-11 items-center justify-between gap-3 text-[15px] hover:text-[#7DFF62]"
                        >
                          <span>{n.date}</span>
                          <span className={`font-bold tabular-nums ${n.pence > 0 ? "text-[#7DFF62]" : "text-white"}`}>
                            {n.pence > 0 ? `${to ? `${to} owes` : "You owe"} them ${formatMoneyPence(n.pence)}` : formatMoneyPence(-n.pence)}
                          </span>
                        </Link>
                      </li>
                    ))}
                  </ul>
                </details>
              </motion.li>
            );
          })}
        </AnimatePresence>
      </ul>
    </>
  );
}
