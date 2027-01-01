"use client";

import { symbolHere } from "@/lib/groups/settings";
import { useState } from "react";
import { createPortal } from "react-dom";
import { motion } from "framer-motion";
import { Pencil, Trash2, Undo2, X } from "@/components/icons";
import type { GameEvent, PlayerState } from "./types";
import {
  actionsFor,
  blockedReason,
  effectiveAmount,
  eventState,
  noActionsReason,
  type CorrectionKind,
} from "./corrections";
import { formatMoney, typedNumber } from "@/lib/money";

/**
 * Bottom sheet (centred card on wider screens) opened by tapping an event in
 * the log. `onApply` returns true when the correction went through; it shows
 * its own error toast when it didn't.
 */
export default function EventCorrectionSheet({
  event,
  events,
  players,
  onApply,
  onClose,
}: {
  event: GameEvent;
  events: GameEvent[];
  players: PlayerState[];
  onApply: (kind: CorrectionKind, amount?: number) => boolean;
  onClose: () => void;
}) {
  const actions = actionsFor(event);
  const blocked = blockedReason(event, events, players);
  const state = eventState(event, events);
  const eff = effectiveAmount(event, events);
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(String(eff));

  const run = (kind: CorrectionKind, amount?: number) => {
    if (onApply(kind, amount)) onClose();
  };
  const submitAmount = () => {
    const n = typedNumber(draft);
    run("amount", Number.isFinite(n) ? n : undefined);
  };

  const btn =
    "w-full min-h-12 px-4 rounded-xl border font-bold text-[15px] inline-flex items-center justify-center gap-2 shadow-[inset_0_1px_0_rgba(255,255,255,0.08),0_3px_0_rgba(0,0,0,0.5)] active:translate-y-px transition-[background-color,border-color,transform] disabled:opacity-40 disabled:pointer-events-none disabled:shadow-none";

  // Look: a small felt-and-rail sheet — the same dark padded rail round a
  // felt face as the event log it was opened from, the event itself read
  // out of a sunk well with a stripe for its state, and tactile buttons.
  const stateStripe =
    state === "removed" ? "before:bg-red-400/80" : state === "active" ? "before:bg-white/20" : "before:bg-yellow-400/80";

  return createPortal(
    <motion.div
      role="dialog"
      aria-modal="true"
      aria-labelledby="event-fix-title"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      className="fixed inset-0 z-[100] bg-black/70 backdrop-blur-md flex items-end md:items-center justify-center md:p-6"
      onClick={onClose}
    >
      <motion.div
        initial={{ y: 40, opacity: 0.8 }}
        animate={{ y: 0, opacity: 1 }}
        exit={{ y: 40, opacity: 0 }}
        transition={{ type: "spring", damping: 28, stiffness: 320 }}
        onClick={(e) => e.stopPropagation()}
        className="w-full md:max-w-sm isolate table-cloth [--dim:0.5] border-[5px] border-b-0 md:border-b-[5px] table-rail rounded-t-[1.75rem] md:rounded-[1.75rem] p-5 pb-[calc(1.25rem+env(safe-area-inset-bottom))] [--rail-shadow:0_-10px_50px] relative"
      >
        <div aria-hidden className="md:hidden mx-auto -mt-2 mb-3 h-1 w-10 rounded-full bg-white/15" />
        <button
          type="button"
          onClick={onClose}
          className="absolute top-3 right-3 text-white/60 hover:text-white inline-flex items-center justify-center w-11 h-11 rounded-full hover:bg-black/30 transition-colors"
          aria-label="Close"
        >
          <X size={20} />
        </button>
        <p className="inline-flex items-center text-2xl font-black tracking-tight">
          Put it right
        </p>
        <div
          className={`mt-3 mr-10 relative overflow-hidden rounded-xl border border-white/[0.08] bg-black/45 shadow-[inset_0_2px_6px_rgba(0,0,0,0.65)] pl-4 pr-3 py-2.5 before:absolute before:inset-y-2 before:left-0 before:w-[3px] before:rounded-r-full ${stateStripe}`}
        >
          <h2 id="event-fix-title" className="text-base font-black leading-snug">
            {event.label}
          </h2>
          {state !== "active" && (
            <p className="mt-0.5 text-sm font-bold text-yellow-300/90">
              {state === "removed" ? "Already undone" : `Edited, now ${formatMoney(eff)}`}
            </p>
          )}
        </div>

        {actions.length === 0 ? (
          <p className="mt-4 pt-3 border-t border-dashed border-white/10 text-sm text-white/60 leading-relaxed">
            {noActionsReason(event)}
          </p>
        ) : (
          <div className="mt-4 pt-3 border-t border-dashed border-white/10 flex flex-col gap-2">
            {blocked && (
              <p className="relative overflow-hidden rounded-xl border border-yellow-400/30 bg-yellow-400/10 pl-4 pr-3 py-2.5 text-sm text-yellow-200 leading-relaxed before:absolute before:inset-y-2 before:left-0 before:w-[3px] before:rounded-r-full before:bg-yellow-400">
                {blocked}
              </p>
            )}
            {actions.includes("unbust") && (
              <button
                type="button"
                disabled={blocked !== null}
                onClick={() => run("unbust")}
                className={`${btn} border-red-500/40 bg-red-500/10 text-red-300 hover:bg-red-500/20 hover:border-red-500/60`}
              >
                <Undo2 size={16} /> Put them back in
              </button>
            )}
            {actions.includes("unhand") && (
              <button
                type="button"
                disabled={blocked !== null}
                onClick={() => run("unhand")}
                className={`${btn} border-red-500/40 bg-red-500/10 text-red-300 hover:bg-red-500/20 hover:border-red-500/60`}
              >
                <Undo2 size={16} /> Take it back
              </button>
            )}
            {actions.includes("amount") &&
              (editing ? (
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    submitAmount();
                  }}
                  className="flex gap-2"
                >
                  <div className="relative flex-1">
                    <span className="absolute left-3 top-1/2 -translate-y-1/2 font-bold text-white/55 pointer-events-none">{symbolHere()}</span>
                    <input
                      autoFocus
                      type="text"
                      inputMode="decimal"
                      aria-label="Correct amount"
                      value={draft}
                      onChange={(e) => setDraft(e.target.value)}
                      className="w-full min-h-12 bg-black/55 border border-white/10 rounded-xl pl-7 pr-3 font-bold text-base text-[#7DFF62] text-right tabular-nums shadow-[inset_0_2px_5px_rgba(0,0,0,0.6)] focus:outline-none focus:border-[#7DFF62] focus:ring-1 focus:ring-[#7DFF62]"
                    />
                  </div>
                  <button
                    type="submit"
                    className="min-h-12 px-5 rounded-xl border-2 border-[#7DFF62]/50 bg-[linear-gradient(180deg,rgba(57,255,20,0.18),rgba(57,255,20,0.06))] text-[#7DFF62] font-black text-sm shadow-[inset_0_1px_0_rgba(255,255,255,0.1),0_3px_0_rgba(0,0,0,0.5)] hover:shadow-[0_0_20px_rgba(57,255,20,0.3)] active:translate-y-px transition-[box-shadow,transform]"
                  >
                    Save
                  </button>
                </form>
              ) : (
                <button
                  type="button"
                  disabled={blocked !== null}
                  onClick={() => setEditing(true)}
                  className={`${btn} border-[#7DFF62]/40 bg-[#7DFF62]/10 text-[#7DFF62] hover:bg-[#7DFF62]/20 hover:border-[#7DFF62]/60`}
                >
                  <Pencil size={16} /> Change the {formatMoney(eff)}
                </button>
              ))}
            {actions.includes("remove") && (
              <button
                type="button"
                disabled={blocked !== null}
                onClick={() => run("remove")}
                className={`${btn} border-red-500/40 bg-red-500/10 text-red-300 hover:bg-red-500/20 hover:border-red-500/60`}
              >
                <Trash2 size={16} /> Take off the {formatMoney(eff)}
              </button>
            )}
            <p className="text-sm text-white/70 leading-snug">
              {event.type === "hand"
                ? "The log keeps the line, marked as undone."
                : "The totals change straight away. The log keeps the old line and notes the fix."}
            </p>
          </div>
        )}
      </motion.div>
    </motion.div>,
    document.body,
  );
}
