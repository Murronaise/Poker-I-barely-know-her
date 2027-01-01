"use client";

// The players on the host's phone (< md): one slim row each, so a whole table
// fits on the screen without scrolling. The two things that happen all night,
// a rebuy and a bust, are right there. Everything else (food, cash out, fixing
// a buy-in, other rebuy amounts) opens under the row when you tap the name.
//
// Only one row is open at a time. "Next" on the phone's keyboard moves to the
// same box for the next player still in, so doing everyone's food is quick.
//
// The boxes are the table's own: same handlers, same state (see
// PlayerRosterRows.tsx, which has the tablet and desktop version).

import { symbolHere } from "@/lib/groups/settings";
import { useId, useRef, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { ChevronDown, Pizza, Undo2 } from "@/components/icons";
import PlayerAvatar from "@/components/PlayerAvatar";
import { DEAL_TARGET_ATTR } from "@/lib/deal-animation";
import { useHat } from "@/lib/use-festive";
import { formatMoney } from "@/lib/money";
import { CHIP_BTN, GuestBadge, SEAT_STRIPE, UNDO_TONE, WELL, type DraftField, type PlayerRowHandlers } from "./PlayerRosterRows";
import { nextPlaying, rowStatus, type RowStatus } from "./rowStatus";
import type { PlayerState } from "./types";

const short = (pounds: number) => formatMoney(pounds, { short: true });

const ROW = "relative before:absolute before:left-0 before:w-[3px] before:rounded-r-full";

const SEAT_SHADOW = "shadow-[inset_0_1px_0_rgba(255,255,255,0.06),0_6px_16px_rgba(0,0,0,0.3)]";
/** Trimmed in gold for whoever's birthday it is. */
const GOLD_SEAT = "border-[#E8C98F]/70 shadow-[inset_0_1px_0_rgba(255,255,255,0.1),0_0_22px_rgba(255,210,63,0.22)]";

/** Which row is open, and which of its boxes to start typing in. */
type Open = { name: string; field?: DraftField } | null;

export default function MobileRoster({
  players,
  rebuyPresets,
  handlers,
}: {
  players: PlayerState[];
  /** Half, usual and double (see rebuyPresetsFor). */
  rebuyPresets: number[];
  handlers: PlayerRowHandlers;
}) {
  const [open, setOpen] = useState<Open>(null);
  const status = (p: PlayerState) => rowStatus(p, handlers.isEditingCashOut(p.name));

  return (
    <div className="flex flex-col gap-2">
      {players.map((p) => {
        const state = status(p);
        if (state !== "playing") return <SettledRow key={p.name} player={p} status={state} onUndo={handlers.undoBust} />;
        const isOpen = open?.name === p.name;
        const next = nextPlaying(players, p.name);
        return (
          <PlayingRow
            key={p.name}
            player={p}
            rebuyPresets={rebuyPresets}
            handlers={handlers}
            open={isOpen}
            startIn={isOpen ? open.field : undefined}
            hasNext={next !== null}
            onToggle={() => setOpen(isOpen ? null : { name: p.name })}
            onNext={(field) => setOpen(next === null ? null : { name: next, field })}
          />
        );
      })}
      {players.some((p) => status(p) === "playing") && (
        <p className="px-2 pt-0.5 text-center text-[13px] text-white/60">
          Tap a name for food, cashing out and other amounts.
        </p>
      )}
    </div>
  );
}

function PlayingRow({
  player: p,
  rebuyPresets,
  handlers,
  open,
  startIn,
  hasNext,
  onToggle,
  onNext,
}: {
  player: PlayerState;
  rebuyPresets: number[];
  handlers: PlayerRowHandlers;
  open: boolean;
  startIn?: DraftField;
  hasNext: boolean;
  onToggle: () => void;
  onNext: (field: DraftField) => void;
}) {
  const reduceMotion = !!useReducedMotion();
  const drawer = useId();
  const row = useRef<HTMLDivElement>(null);
  const [half, usual, double] = rebuyPresets;
  const birthday = useHat(p.name) === "birthday";

  const box = (field: DraftField, label: string, value: number | null, tone: string, onBlur?: (name: string) => void) => (
    <label className="flex flex-col gap-1 text-[13px] font-bold text-white/65">
      <span className="inline-flex items-center gap-1">
        {field === "foodSpend" && <Pizza size={13} aria-hidden="true" className="text-pink-400/80" />}
        {label}
      </span>
      <span className="relative">
        <span className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-sm text-white/55">{symbolHere()}</span>
        <input
          type="text"
          inputMode="decimal"
          pattern="[0-9]*[.,]?[0-9]*"
          autoComplete="off"
          autoFocus={startIn === field}
          enterKeyHint={hasNext ? "next" : "done"}
          aria-label={`${label} for ${p.name}`}
          value={handlers.displayMoney(p.name, field, value)}
          onChange={(e) => handlers.setPlayerInput(p.name, field, e.target.value)}
          onFocus={(e) => e.currentTarget.select()}
          onBlur={() => {
            handlers.clearDraft(p.name, field);
            onBlur?.(p.name);
          }}
          onKeyDown={(e) => {
            if (e.key !== "Enter") return;
            e.preventDefault();
            if (hasNext) onNext(field);
            else e.currentTarget.blur();
          }}
          placeholder={field === "cashOut" ? "—" : "0"}
          className={`${WELL} min-h-11 rounded-lg py-2 pl-6 pr-2 text-base ${tone}`}
        />
      </span>
    </label>
  );

  return (
    <div
      ref={row}
      className={`${ROW} rounded-2xl border bg-[linear-gradient(160deg,rgba(8,11,13,0.76),rgba(5,7,9,0.86))] pl-3 pr-2 transition-colors before:inset-y-3 scroll-mb-40 scroll-mt-20 ${
        birthday ? GOLD_SEAT : `${open ? "border-[#7DFF62]/40" : "border-white/[0.13]"} ${SEAT_SHADOW}`
      } ${SEAT_STRIPE.playing}`}
    >
      <div className="flex items-center gap-1.5 py-1.5">
        {/* The avatar MUST stay this button's first child (DealAnimation targets it). */}
        <button
          type="button"
          onClick={onToggle}
          aria-expanded={open}
          aria-controls={open ? drawer : undefined}
          className="flex min-h-12 min-w-0 flex-1 items-center gap-2.5 rounded-xl text-left"
          {...{ [DEAL_TARGET_ATTR]: p.name }}
        >
          <PlayerAvatar
            name={p.name}
            avatarUrl={p.avatar_url}
            size={40}
            className="shrink-0 rounded-full border border-white/10 ring-2 ring-[#7DFF62]/25"
          />
          <span className="min-w-0 flex-1">
            <span className="flex items-center gap-1">
              <span className="truncate text-base font-bold leading-tight">{p.name}</span>
              <ChevronDown
                size={16}
                aria-hidden="true"
                className={`shrink-0 text-white/55 transition-transform duration-200 max-[339px]:hidden ${open ? "rotate-180" : ""}`}
              />
            </span>
            {/* One line high, so whatever doesn't fit drops out whole instead of being cut in half. */}
            <span className="flex h-5 flex-wrap items-center gap-x-2 overflow-hidden whitespace-nowrap text-[13px] font-bold leading-snug tabular-nums text-[#7DFF62]/85">
              {/* Drops in when it changes, so a rebuy is seen to land. */}
              <AnimatePresence initial={false} mode="popLayout">
                <motion.span
                  key={p.buyIn}
                  initial={reduceMotion ? false : { y: -12, opacity: 0, color: "#ffffff" }}
                  animate={{ y: 0, opacity: 1, color: "rgba(57,255,20,0.85)" }}
                  exit={reduceMotion ? { opacity: 0, transition: { duration: 0 } } : { y: 12, opacity: 0 }}
                  transition={{ duration: 0.3 }}
                >
                  {short(p.buyIn)} in
                </motion.span>
              </AnimatePresence>
              {p.foodSpend > 0 && (
                <span className="inline-flex items-center gap-1 text-yellow-400/90">
                  <Pizza size={12} aria-hidden="true" />
                  <span className="sr-only">food </span>
                  {short(p.foodSpend)}
                </span>
              )}
              {p.guest && <GuestBadge />}
            </span>
          </span>
        </button>
        <button
          type="button"
          onClick={() => handlers.rebuyPlayer(p.name, usual)}
          aria-label={`${p.name} rebuys ${short(usual)}`}
          className={`${CHIP_BTN} min-h-11 shrink-0 gap-1 px-3 text-sm`}
        >
          {/* Narrow phones: "+£25", so the name still fits. */}
          <span className="max-[399px]:hidden">Rebuy</span>
          <span>
            <span className="min-[400px]:hidden">+</span>
            {short(usual)}
          </span>
        </button>
        <button
          type="button"
          onClick={() => handlers.bustPlayer(p.name)}
          aria-label={`${p.name} is bust`}
          // Set apart from Rebuy, so a thumb doesn't catch it.
          className="ml-1.5 min-h-11 shrink-0 rounded-xl border border-white/10 bg-black/30 px-3 text-sm font-bold text-white/65 transition-colors hover:border-red-500/30 hover:text-red-400 active:bg-red-500/25"
        >
          Bust
        </button>
      </div>

      <AnimatePresence initial={false}>
        {open && (
          <motion.div
            id={drawer}
            className="overflow-y-clip"
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: reduceMotion ? 0 : 0.22, ease: "easeOut" }}
            // Opened near the bottom of the screen: bring it out from under the footer.
            onAnimationComplete={(to) => {
              if (typeof to !== "object" || !("height" in to) || to.height !== "auto") return;
              row.current?.scrollIntoView({ block: "nearest", behavior: reduceMotion ? "auto" : "smooth" });
            }}
          >
            <div className="border-t border-dashed border-white/10 pb-3 pt-2.5">
              <div className="grid grid-cols-3 gap-2">
                {box("buyIn", "Buy-in", p.buyIn, "text-[#7DFF62] focus:border-[#7DFF62] focus:ring-[#7DFF62]", handlers.commitBuyInChange)}
                {box("foodSpend", "Food", p.foodSpend, "text-yellow-400 focus:border-yellow-400 focus:ring-yellow-400")}
                {box("cashOut", "Cash out", p.cashOut, "text-white focus:border-red-400 focus:ring-red-400", handlers.commitCashOutChange)}
              </div>
              <div className="mt-2.5 flex items-center gap-2 text-[13px] font-bold text-white/65">
                Or rebuy
                {[half, double].map((amount) => (
                  <button
                    key={amount}
                    type="button"
                    onClick={() => handlers.rebuyPlayer(p.name, amount)}
                    aria-label={`${p.name} rebuys ${short(amount)}`}
                    className={`${CHIP_BTN} min-h-11 px-4 text-sm`}
                  >
                    {short(amount)}
                  </button>
                ))}
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

/** Out of chips or cashed out: name, how they did, and a way back. */
function SettledRow({
  player: p,
  status,
  onUndo,
}: {
  player: PlayerState;
  status: Exclude<RowStatus, "playing">;
  onUndo: (name: string) => void;
}) {
  const net = (p.cashOut ?? 0) - p.buyIn - p.foodSpend;
  return (
    <div
      className={`${ROW} overflow-hidden flex items-center gap-2.5 rounded-xl border border-white/[0.08] bg-[#070909]/75 py-1 pl-3.5 pr-1 before:inset-y-2 ${SEAT_STRIPE[status]}`}
    >
      <PlayerAvatar
        name={p.name}
        avatarUrl={p.avatar_url}
        size={30}
        className="shrink-0 rounded-full border border-white/10 opacity-70 grayscale-[40%]"
      />
      <span className="truncate text-[15px] font-bold text-white/65">{p.name}</span>
      <span className={`shrink-0 text-[13px] font-bold ${status === "busted" ? "text-red-400/80" : "text-white/60"}`}>
        {status === "busted" ? "Bust" : "Out"}
      </span>
      <span
        className={`ml-auto shrink-0 text-[15px] font-black tabular-nums ${net >= 0 ? "text-[#7DFF62]" : "text-red-400"}`}
      >
        {formatMoney(net, { signed: true })}
      </span>
      <button
        type="button"
        onClick={() => onUndo(p.name)}
        aria-label={`Undo ${p.name}'s ${status === "busted" ? "bust" : "cash-out"}`}
        className={`inline-flex min-h-11 min-w-11 shrink-0 items-center justify-center rounded-lg border transition-colors ${UNDO_TONE[status]}`}
      >
        <Undo2 size={16} />
      </button>
    </div>
  );
}
