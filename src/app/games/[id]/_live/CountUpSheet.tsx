"use client";

// End Game's count-up: everyone on one screen, with what's still to count at the
// top. Opened by calculateResults whenever somebody has no cash-out yet, or the
// totals don't match.
//
// The boxes here ARE the table's own cash-out boxes (same handlers, same state),
// so closing the sheet loses nothing and there's never a second copy of the money
// to disagree with the first. The sums live in countUp.ts.
//
// A count a player has sent is only ever a pointer to the host's own recount
// (ChipRequestsPanel). Toby's rule: their number doesn't count until his matches.

import { symbolHere } from "@/lib/groups/settings";
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { motion, useReducedMotion } from "framer-motion";
import { AlertTriangle, CheckCircle2, ChevronRight, Coins, Undo2, X } from "@/components/icons";
import PlayerAvatar from "@/components/PlayerAvatar";
import type { ChipCountRequestRow } from "@/lib/chip-requests-db";
import { formatMoney, formatMoneyPence } from "@/lib/money";
import { countUp, countUpOrder, countUpText, nextBlank, type CountUpState } from "./countUp";
import { GuestBadge, type PlayerRowHandlers } from "./PlayerRosterRows";
import type { PlayerState } from "./types";

const TONE: Record<CountUpState, { box: string; text: string; bar: string }> = {
  counting: { box: "border-cyan-400/35 bg-cyan-400/[0.07]", text: "text-white", bar: "#E8C98F" },
  balanced: { box: "border-[#7DFF62]/45 bg-[#7DFF62]/10", text: "text-[#7DFF62]", bar: "#7DFF62" },
  over: { box: "border-red-500/55 bg-red-500/10", text: "text-red-400", bar: "#FF6F61" },
  short: { box: "border-red-500/55 bg-red-500/10", text: "text-red-400", bar: "#FF6F61" },
};

/** The part of the screen a phone's keyboard isn't covering, so the total stays in view while typing. */
function useVisibleArea(): { top: number; height: number } | null {
  const [area, setArea] = useState<{ top: number; height: number } | null>(null);
  useEffect(() => {
    const view = window.visualViewport;
    if (!view) return;
    // Zoomed in by pinching: leave the sheet alone, or it would shrink under their fingers.
    const read = () => setArea(view.scale > 1.01 ? null : { top: view.offsetTop, height: view.height });
    const id = window.setTimeout(read, 0);
    view.addEventListener("resize", read);
    view.addEventListener("scroll", read);
    return () => {
      window.clearTimeout(id);
      view.removeEventListener("resize", read);
      view.removeEventListener("scroll", read);
    };
  }, []);
  return area;
}

export default function CountUpSheet({
  players,
  handlers,
  sentCounts,
  onReview,
  onSplit,
  onDone,
  onTest,
  onClose,
}: {
  players: PlayerState[];
  /** The live table's own handlers, so typing here is typing at the table. */
  handlers: PlayerRowHandlers;
  /** Final counts players have sent from their phones, still waiting for the host's recount. */
  sentCounts: ChipCountRequestRow[];
  onReview: (requestId: string) => void;
  /** Everyone's in, it doesn't match, and nobody can find why. */
  onSplit: () => void;
  onDone: () => void;
  /** "It was a test": end it with nobody counted and nothing saved. Left out where that can't be said. */
  onTest?: () => void;
  onClose: () => void;
}) {
  const reduceMotion = !!useReducedMotion();
  const area = useVisibleArea();
  const listRef = useRef<HTMLUListElement>(null);
  const boxes = useRef(new Map<string, HTMLInputElement>());
  // Fixed when the sheet opens: rows mustn't jump about while you type.
  const [openingOrder] = useState(() => countUpOrder(players));

  const totals = countUp(players);
  const { title, detail } = countUpText(totals);
  const tone = TONE[totals.state];
  const counted = totals.potPence > 0 ? Math.min(100, (totals.countedPence / totals.potPence) * 100) : 0;
  const canSplit = totals.blanks.length === 0 && totals.leftPence !== 0;

  const place = (name: string) => {
    const i = openingOrder.indexOf(name);
    return i < 0 ? openingOrder.length : i;
  };
  const rows = [...players].sort((a, b) => place(a.name) - place(b.name));
  const order = rows.map((p) => p.name);

  // When the keyboard opens, keep the box being typed in on screen.
  useEffect(() => {
    const el = document.activeElement;
    if (el instanceof HTMLInputElement && listRef.current?.contains(el)) el.scrollIntoView({ block: "nearest" });
  }, [area]);

  // On <body>: the page's own layer sits under the site's top bar, which would
  // cover the title and Close button with eight or more players.
  return createPortal(
    <motion.div
      role="dialog"
      aria-modal="true"
      aria-labelledby="count-up-title"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      style={area ? { top: area.top, height: area.height, bottom: "auto" } : undefined}
      className="fixed inset-0 z-[100] bg-black/75 flex items-end md:items-center justify-center md:p-6"
      onClick={onClose}
    >
      <motion.div
        initial={reduceMotion ? false : { y: 40, opacity: 0.8 }}
        animate={{ y: 0, opacity: 1 }}
        exit={reduceMotion ? { opacity: 0 } : { y: 40, opacity: 0 }}
        transition={{ type: "spring", damping: 28, stiffness: 320 }}
        onClick={(e) => e.stopPropagation()}
        // The total and the buttons stay put; only the players scroll between them.
        className="relative isolate w-full md:max-w-md max-h-[97%] flex flex-col overflow-hidden bg-[linear-gradient(#1b1f22,#0c0e10_120px)] rounded-t-[20px] md:rounded-[20px] shadow-[0_0_0_1px_#59636b,0_20px_60px_#000]"
      >
        <div className="shrink-0 px-4 pt-3 pb-3 border-b border-white/[0.08]">
          <div className="mb-2 flex items-center justify-between gap-2">
            <h2 id="count-up-title" className="min-w-0 flex-1 text-[19px] font-bold leading-tight">
              Count everyone up
            </h2>
            {/* Up here, so it's in view with ten players listed and with the keyboard up. */}
            {onTest && (
              <button
                type="button"
                onClick={onTest}
                className="min-h-11 shrink-0 rounded-full border border-white/25 bg-black/30 px-3.5 text-sm font-bold text-white/80 hover:text-white hover:border-white/40 active:translate-y-px transition-colors"
              >
                It was a test
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="Close"
              className="-mr-2 inline-flex items-center justify-center w-11 h-11 rounded-full text-white/60 hover:text-white hover:bg-black/30 transition-colors"
            >
              <X size={20} />
            </button>
          </div>
          <div
            role="status"
            className={`rounded-xl border-2 px-3.5 py-2.5 transition-colors ${tone.box}`}
          >
            <p className={`flex items-center gap-2 text-xl font-bold tabular-nums leading-tight ${tone.text}`}>
              {totals.state === "balanced" && <CheckCircle2 size={20} aria-hidden className="shrink-0" />}
              {(totals.state === "over" || totals.state === "short") && (
                <AlertTriangle size={20} aria-hidden className="shrink-0" />
              )}
              {title}
            </p>
            <p className="text-sm text-white/70 tabular-nums">{detail}</p>
            <div
              aria-hidden
              className="mt-2 h-2 overflow-hidden rounded-full border border-white/[0.06] bg-black/55"
            >
              <motion.div
                className="h-full rounded-full"
                initial={false}
                animate={{ width: `${counted}%` }}
                transition={reduceMotion ? { duration: 0 } : { type: "spring", damping: 26, stiffness: 180 }}
                style={{ background: tone.bar, boxShadow: `0 0 10px ${tone.bar}80` }}
              />
            </div>
          </div>
        </div>

        <ul ref={listRef} className="flex-1 min-h-0 overflow-y-auto overscroll-contain px-3 py-2.5 flex flex-col gap-1.5">
          {rows.map((p, i) => {
            const blank = p.cashOut === null;
            // While a 0 is still being typed it stays a box, so "0.50" can be finished.
            const bust = p.cashOut === 0 && !handlers.isEditingCashOut(p.name);
            const sent = blank ? sentCounts.find((r) => r.playerName === p.name) : undefined;
            const last = totals.lastOne?.name === p.name ? totals.lastOne : null;
            return (
              <motion.li
                key={p.name}
                initial={reduceMotion ? false : { opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: reduceMotion ? 0 : Math.min(i, 8) * 0.03 }}
                className={`relative shrink-0 flex flex-wrap items-center gap-x-2.5 max-[339px]:gap-x-1.5 gap-y-1.5 rounded-xl border border-white/[0.06] bg-[#15171A] pl-3.5 pr-2 py-1.5 before:absolute before:inset-y-2 before:left-0 before:w-[3px] before:rounded-r-full ${
                  bust ? "before:bg-red-500/70" : blank ? "before:bg-cyan-400/80" : "before:bg-[#7DFF62]/80"
                }`}
              >
                <PlayerAvatar
                  name={p.name}
                  avatarUrl={p.avatar_url}
                  size={34}
                  className={`rounded-full border border-white/10 shrink-0 ${bust ? "opacity-60 grayscale-[40%]" : ""}`}
                />
                <div className="flex-1 min-w-0">
                  <p className="flex items-center gap-1.5 min-w-0">
                    <span className={`text-base font-bold truncate ${bust ? "text-white/65" : ""}`}>{p.name}</span>
                    {p.guest && <GuestBadge />}
                  </p>
                  <p className="text-xs text-white/60 tabular-nums whitespace-nowrap">{formatMoney(p.buyIn)} in</p>
                </div>

                {bust ? (
                  <>
                    <span className="text-sm font-bold text-red-400/90">Bust</span>
                    <button
                      type="button"
                      onClick={() => handlers.undoBust(p.name)}
                      aria-label={`Undo ${p.name}'s bust`}
                      className="shrink-0 inline-flex items-center justify-center w-11 h-11 rounded-lg border border-red-500/30 bg-red-500/10 text-red-400 hover:bg-red-500/20 transition-colors"
                    >
                      <Undo2 size={15} />
                    </button>
                  </>
                ) : (
                  <>
                    {blank && (
                      <button
                        type="button"
                        onClick={() => handlers.bustPlayer(p.name)}
                        aria-label={`Mark ${p.name} as bust`}
                        className="shrink-0 min-h-11 px-3 max-[339px]:px-2 rounded-lg border border-white/10 bg-black/30 text-sm font-bold text-white/65 hover:text-red-400 hover:border-red-500/30 active:bg-red-500/20 transition-colors"
                      >
                        Bust
                      </button>
                    )}
                    {/* Bust has gone once there's a figure, so the box takes its room. */}
                    <div className={`relative shrink-0 ${blank ? "w-24 max-[339px]:w-20" : "w-28"}`}>
                      <span className="absolute left-2.5 top-1/2 -translate-y-1/2 text-sm font-bold text-white/55 pointer-events-none">
                        {symbolHere()}
                      </span>
                      <input
                        ref={(el) => {
                          if (el) boxes.current.set(p.name, el);
                          else boxes.current.delete(p.name);
                        }}
                        type="text"
                        inputMode="decimal"
                        pattern="[0-9]*[.,]?[0-9]*"
                        autoComplete="off"
                        enterKeyHint={totals.blanks.some((n) => n !== p.name) ? "next" : "done"}
                        aria-label={`${p.name}'s cash-out`}
                        value={handlers.displayMoney(p.name, "cashOut", p.cashOut)}
                        onChange={(e) => handlers.setPlayerInput(p.name, "cashOut", e.target.value)}
                        onFocus={(e) => e.currentTarget.select()}
                        onBlur={() => {
                          handlers.clearDraft(p.name, "cashOut");
                          handlers.commitCashOutChange(p.name);
                        }}
                        onKeyDown={(e) => {
                          if (e.key !== "Enter") return;
                          e.preventDefault();
                          const next = nextBlank(order, totals.blanks, p.name);
                          if (next) boxes.current.get(next)?.focus();
                          else e.currentTarget.blur();
                        }}
                        placeholder="—"
                        className="w-full min-h-11 rounded-lg border border-white/10 bg-black/55 py-2 pl-6 pr-2.5 text-right text-lg font-bold tabular-nums text-white focus:outline-none focus:border-[#7DFF62] focus:ring-1 focus:ring-[#7DFF62] transition-all"
                      />
                    </div>
                  </>
                )}

                {last && (
                  <p className="basis-full pb-0.5 text-sm text-white/75">
                    {last.pence > 0 ? (
                      <>
                        Last one. Should come to{" "}
                        <span className="font-bold tabular-nums text-[#7DFF62]">{formatMoneyPence(last.pence)}</span>
                      </>
                    ) : (
                      "Last one. Should have nothing left."
                    )}
                  </p>
                )}
                {sent && (
                  <button
                    type="button"
                    onClick={() => onReview(sent.id)}
                    className="basis-full min-h-11 mb-0.5 inline-flex items-center gap-2 rounded-lg border border-cyan-400/35 bg-cyan-400/10 px-3 text-sm font-bold text-cyan-300 hover:bg-cyan-400/15 hover:border-cyan-400/60 active:translate-y-px transition-colors"
                  >
                    <Coins size={15} aria-hidden className="shrink-0" />
                    <span className="tabular-nums">Sent you {formatMoneyPence(sent.claimedTotalPence)}</span>
                    <span className="ml-auto inline-flex items-center gap-0.5">
                      Check it <ChevronRight size={15} aria-hidden />
                    </span>
                  </button>
                )}
              </motion.li>
            );
          })}
        </ul>

        <div className="shrink-0 px-4 pt-3 pb-[calc(1rem+env(safe-area-inset-bottom))] border-t border-white/[0.08] flex flex-col gap-2">
          <button
            type="button"
            onClick={onDone}
            disabled={totals.state !== "balanced"}
            className={`w-full min-h-[54px] rounded-full border-2 text-[17px] font-bold transition-all ${
              totals.state === "balanced"
                ? "border-[#7DFF62] bg-[#7DFF62] text-[#070909] hover:bg-[#95ff7e] active:translate-y-px"
                : "border-white/10 bg-black/40 text-white/50"
            }`}
          >
            End game
          </button>
          {canSplit ? (
            <button
              type="button"
              onClick={onSplit}
              className="w-full min-h-11 rounded-xl border border-white/20 bg-black/30 px-3 text-sm font-bold text-white/65 hover:text-white/80 hover:border-white/30 active:translate-y-px transition-colors"
            >
              Can&apos;t find it? Share out the {formatMoneyPence(Math.abs(totals.leftPence))}
            </button>
          ) : (
            totals.state !== "balanced" && (
              <p className="text-center text-sm text-white/60">Once everybody has an amount, even 0, you can share out a gap here. Close this any time: what you&apos;ve typed is kept.</p>
            )
          )}
        </div>
      </motion.div>
    </motion.div>,
    document.body,
  );
}
