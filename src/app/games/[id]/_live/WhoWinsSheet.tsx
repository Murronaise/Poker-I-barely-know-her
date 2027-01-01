"use client";

// "Who wins?": the host taps in the cards people have turned over, and it names
// the winner and says why. Most arguments come from Omaha's "exactly two of your
// own cards", so a hand that only looks like a flush says so.
//
// Only cards everyone at the table can already see. LiveGameBoard holds them in
// memory, so closing this half way loses nothing, and nothing is saved or sent
// unless the host picks the winner as Hand of the Night.
//
// The cards and the answer are in showdown.ts, tested. What it shares with the
// Hand Helper is in cardSheet.tsx.

import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { ArrowLeftRight, ArrowUp, Crown, Plus, Star, Undo2, X } from "@/components/icons";
import PlayerAvatar from "@/components/PlayerAvatar";
import { nightHandValue, sameNightHand, theirHand, type NightHand } from "@/lib/hand-of-the-night";
import { cardKey, describeHand, rankLabel, suitSymbol, type Card, type Suit } from "@/lib/poker-hand";
import { playSound } from "@/lib/sound-pack";
import { cardName, CardSpace, DOCK, DockButton, NextHandButton, PILL, PILL_OFF, SHEET, TrapNote, TRAY } from "./cardSheet";
import { cardsIn, HOLE_CARDS, type HandHelperState } from "./handHelper";
import {
  addHand,
  canSwitch,
  cardAt,
  cardsLeft,
  createShowdown,
  describeSpot,
  fillRow,
  headline,
  judge,
  nextSpot,
  nightHandFrom,
  onlyThese,
  placeCard,
  reason,
  removeCard,
  sameSpot,
  stageOf,
  switchVariant,
  TABLE,
  takenKeys,
  undoLast,
  type ShowdownState,
  type ShownCards,
  type Spot,
} from "./showdown";
import SuitPicker from "./SuitPicker";

/** How far the open suit's 13 cards come up over the list. */
const SUIT_CARDS_HEIGHT = 160;

export default function WhoWinsSheet({
  draft,
  onDraftChange,
  players,
  helper,
  best,
  onSaveBest,
  onUndoBest,
  onClose,
}: {
  draft: ShowdownState;
  onDraftChange: (next: ShowdownState) => void;
  /** Everyone who could be showing, still in first. */
  players: { name: string; avatar_url?: string }[];
  /** The host's own Hand Helper, so they don't type the same cards twice. */
  helper: HandHelperState;
  /** Tonight's Hand of the Night so far. */
  best: NightHand | null;
  onSaveBest: (hand: NightHand) => void;
  onUndoBest: () => void;
  onClose: () => void;
}) {
  const reduceMotion = !!useReducedMotion();
  /** A space tapped to fill or change. Otherwise the next empty one is up. */
  const [picked, setPicked] = useState<Spot | null>(null);
  const [openSuit, setOpenSuit] = useState<Suit | null>(null);
  /** Whose five cards are lit up: the winner's, unless you've tapped someone else. */
  const [looking, setLooking] = useState<string | null>(null);
  /** What was just cleared, in case that was a mistake. */
  const [cleared, setCleared] = useState<ShowdownState | null>(null);
  const scroller = useRef<HTMLDivElement>(null);

  const verdict = useMemo(() => judge(draft), [draft]);
  const { shown, winners } = verdict;
  const title = headline(verdict);
  const candidate = nightHandFrom(draft, verdict);
  const isBest = sameNightHand(candidate, best);

  const target = picked ?? nextSpot(draft);
  const pickedCard = picked && cardAt(draft, picked);
  const started = draft.order.length > 0 || draft.hands.length > 0;
  const others = players.filter((p) => !draft.hands.some((h) => h.name === p.name));
  const pictureOf = (name: string) => players.find((p) => p.name === name)?.avatar_url;

  const focus = looking ? shown.filter((h) => h.name === looking) : winners;
  const lit = new Set(focus.flatMap((h) => h.value.cards.map(cardKey)));

  /** Every change to the cards. The open suit closes unless there's more of the same row to fill. */
  const change = (next: ShowdownState, keepSuitOpen = false) => {
    setPicked(null);
    setLooking(null);
    if (!keepSuitOpen) setOpenSuit(null);
    onDraftChange(next);
  };

  const pick = (card: Card) => {
    if (!target) return;
    navigator.vibrate?.(8);
    const next = placeCard(draft, target, card);
    setCleared(null);
    change(next, stageOf(nextSpot(next)) === stageOf(target));
    const after = judge(next);
    const settled = after.final && after.shown.length > 1 && after.winners.length > 0;
    if (settled && !(verdict.final && winners.length > 0)) playSound("cashout");
  };

  const clear = () => {
    setCleared(draft);
    change(createShowdown(draft.variant));
  };

  /** What's in the Hand Helper for the row about to be filled, if it all fits. */
  const copied = ((): Card[] | null => {
    if (!target || target.index > 0) return null;
    const table = target.row === TABLE;
    if (!table && helper.variant !== draft.variant) return null;
    const cards = cardsIn(table ? helper.board : helper.hole);
    if (cards.length < (table ? 3 : HOLE_CARDS[draft.variant])) return null;
    const taken = takenKeys(draft, null);
    return cards.some((c) => taken.has(cardKey(c))) ? null : cards;
  })();

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      if (openSuit) setOpenSuit(null);
      else onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [openSuit, onClose]);

  // Keep the row being filled in sight, above the open suit's cards.
  const row = target?.row;
  useEffect(() => {
    if (!row) return;
    scroller.current
      ?.querySelector(`[data-row="${CSS.escape(row)}"]`)
      ?.scrollIntoView({ block: "nearest", behavior: reduceMotion ? "auto" : "smooth" });
  }, [row, openSuit, reduceMotion]);

  // And go back up to the answer when there is one.
  useEffect(() => {
    if (title) scroller.current?.scrollTo({ top: 0, behavior: reduceMotion ? "auto" : "smooth" });
  }, [title, reduceMotion]);

  const spaces = (name: string, cards: (Card | null)[]) => {
    const firstEmpty = cards.indexOf(null);
    return cards.map((card, index) => {
      const here: Spot = { row: name, index };
      const select = () => {
        setPicked(sameSpot(picked, here) ? null : here);
        setOpenSuit(null);
      };
      return (
        <CardSpace
          key={index}
          card={card}
          size={name === TABLE ? "slot" : "mini"}
          selected={sameSpot(target, here)}
          lit={!!card && lit.has(cardKey(card))}
          faded={!!card && lit.size > 0 && !lit.has(cardKey(card))}
          label={card ? `${cardName(card)}. Tap to change` : `${describeSpot(draft, here)}, empty`}
          onClick={card || index === firstEmpty ? select : undefined}
          className={name === TABLE && index >= 3 ? "ml-1" : ""}
        />
      );
    });
  };

  const prompt = pickedCard
    ? `Change the ${rankLabel(pickedCard.rank)}${suitSymbol(pickedCard.suit)}`
    : target
      ? describeSpot(draft, target)
      : draft.hands.length === 0
        ? "Now, who's showing?"
        : draft.hands.length === 1
          ? "Anyone else showing?"
          : "Every card's in";

  // Two of Omaha's four are enough for a hand, and some people only turn over two.
  const filling = target && draft.hands.find((h) => h.name === target.row);
  const canStop = !pickedCard && filling && cardsLeft(filling) > 0 && cardsIn(filling.cards).length >= 2;

  // On <body>: the page's own layer sits under the site's top bar (see CountUpSheet).
  return createPortal(
    <motion.div
      role="dialog"
      aria-modal="true"
      aria-labelledby="who-wins-title"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      className="fixed inset-0 z-[100] bg-black/80 backdrop-blur-md flex items-end md:items-center justify-center md:p-6"
      onClick={onClose}
    >
      <motion.div
        initial={reduceMotion ? false : { y: 40, opacity: 0.8 }}
        animate={{ y: 0, opacity: 1 }}
        exit={reduceMotion ? { opacity: 0 } : { y: 40, opacity: 0 }}
        transition={{ type: "spring", damping: 28, stiffness: 320 }}
        onClick={(e) => e.stopPropagation()}
        // One height throughout, so the table's cards and the suits stay put
        // while the names and the answer come and go between them.
        className={`${SHEET} h-[97%] md:h-[46rem] md:max-h-full md:max-w-md`}
      >
        <div className="shrink-0 flex items-center gap-1.5 pl-3.5 pr-1 pt-1.5">
          <h2 id="who-wins-title" className="mr-auto min-w-0 truncate text-[17px] font-black tracking-tight">
            Who wins?
          </h2>
          {canSwitch(draft) && (
            <button
              type="button"
              onClick={() => change(switchVariant(draft))}
              aria-label={`Playing ${draft.variant === "omaha" ? "Omaha. Switch to Hold'em" : "Hold'em. Switch to Omaha"}`}
              className={`${PILL} shrink-0 ${PILL_OFF}`}
            >
              {draft.variant === "omaha" ? "Omaha" : "Hold'em"}
              <ArrowLeftRight size={13} aria-hidden className="text-[#7DFF62]/80" />
            </button>
          )}
          {started && target && <DockButton onClick={clear}>Clear</DockButton>}
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-white/60 transition-colors hover:bg-black/30 hover:text-white"
          >
            <X size={20} />
          </button>
        </div>

        <div className={TRAY}>
          <p className="mb-1.5 text-[13px] font-semibold text-white/65">On the table</p>
          <div className="flex gap-[5px]">{spaces(TABLE, draft.board)}</div>
        </div>

        <div
          ref={scroller}
          className="flex min-h-0 flex-1 flex-col overflow-y-auto overscroll-contain px-2.5 pt-2.5 pb-3 max-[359px]:px-1 [&>*]:shrink-0"
          style={openSuit ? { paddingBottom: SUIT_CARDS_HEIGHT, scrollPaddingBottom: SUIT_CARDS_HEIGHT } : undefined}
        >
          <div aria-live="polite">
            <AnimatePresence initial={false}>
              {winners.length > 0 && (
                <motion.div
                  key={title}
                  initial={reduceMotion ? { opacity: 0 } : { opacity: 0, scale: 0.92, y: 12 }}
                  animate={{ opacity: 1, scale: 1, y: 0 }}
                  exit={{ opacity: 0, transition: { duration: 0 } }}
                  transition={{ type: "spring", damping: 18, stiffness: 300 }}
                  className="mb-2 rounded-2xl border border-[#7DFF62]/45 bg-[radial-gradient(ellipse_at_20%_0%,rgba(57,255,20,0.2),rgba(57,255,20,0.05)_60%)] p-3 shadow-[inset_0_1px_0_rgba(255,255,255,0.1),0_0_24px_rgba(57,255,20,0.18)]"
                >
                  <div className="flex items-center gap-3">
                    <span className="relative shrink-0">
                      <span className="flex -space-x-5">
                        {winners.slice(0, 3).map((w) => (
                          <PlayerAvatar
                            key={w.name}
                            name={w.name}
                            avatarUrl={pictureOf(w.name)}
                            size={54}
                            className="ring-2 ring-[#7DFF62] shadow-[0_0_16px_rgba(57,255,20,0.45)]"
                          />
                        ))}
                      </span>
                      {shown.length > 1 && (
                        <motion.span
                          aria-hidden
                          initial={reduceMotion ? false : { y: -18, rotate: -30, opacity: 0 }}
                          animate={{ y: 0, rotate: -10, opacity: 1 }}
                          transition={{ delay: reduceMotion ? 0 : 0.18, type: "spring", damping: 9, stiffness: 260 }}
                          className="absolute -top-3 left-1 text-amber-300 drop-shadow-[0_2px_4px_rgba(0,0,0,0.8)]"
                        >
                          <Crown size={22} fill="currentColor" strokeWidth={1.5} />
                        </motion.span>
                      )}
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="text-[22px] font-black leading-tight text-[#7DFF62]">{title}</p>
                      <p className="text-[15px] font-bold leading-snug">{describeHand(winners[0].value)}</p>
                      {reason(verdict) && <p className="text-sm leading-snug text-white/70">{reason(verdict)}</p>}
                    </div>
                  </div>
                  {candidate &&
                    (isBest ? (
                      <div className="mt-2.5 flex items-center gap-1.5">
                        <motion.p
                          initial={reduceMotion ? false : { scale: 0.9 }}
                          animate={{ scale: 1 }}
                          transition={{ type: "spring", damping: 10, stiffness: 300 }}
                          className="flex min-h-11 flex-1 items-center justify-center gap-1.5 rounded-xl border border-amber-300/60 bg-amber-300/15 px-2 text-sm font-black text-amber-200 shadow-[0_0_18px_rgba(252,211,77,0.25)]"
                        >
                          <Star size={16} fill="currentColor" aria-hidden /> Hand of the Night
                        </motion.p>
                        <DockButton onClick={onUndoBest}>
                          <Undo2 size={14} aria-hidden /> Undo
                        </DockButton>
                      </div>
                    ) : (
                      <>
                        <button
                          type="button"
                          onClick={() => onSaveBest(candidate)}
                          className="mt-2.5 flex min-h-11 w-full items-center justify-center gap-1.5 rounded-xl border border-amber-300/40 bg-amber-300/10 px-2 text-sm font-bold text-amber-200 shadow-[inset_0_1px_0_rgba(255,255,255,0.08),0_2px_0_rgba(0,0,0,0.45)] transition-colors hover:bg-amber-300/20 active:translate-y-px"
                        >
                          <Star size={16} aria-hidden /> Save as Hand of the Night
                        </button>
                        {best && (
                          <p className="mt-1.5 text-center text-[13px] text-white/65">
                            Instead of {theirHand(best.player, nightHandValue(best))}
                          </p>
                        )}
                      </>
                    ))}
                </motion.div>
              )}
            </AnimatePresence>
          </div>

          {draft.hands.length === 0 && (
            <div className="rounded-2xl border border-dashed border-white/15 bg-black/30 px-4 py-4 text-center shadow-[inset_0_2px_6px_rgba(0,0,0,0.5)]">
              <p className="text-base font-bold">Put in the cards people have turned over</p>
              <p className="mt-1 text-sm text-white/65">
                The table&apos;s first, then tap who&apos;s showing. Nothing is saved unless you save it.
              </p>
            </div>
          )}

          <ul className="flex flex-col gap-2">
            {draft.hands.map((hand) => {
              const result = shown.find((h) => h.name === hand.name);
              return (
                <ShownRow
                  key={hand.name}
                  hand={hand}
                  text={result ? describeHand(result.value) : null}
                  won={winners.some((w) => w.name === hand.name)}
                  lost={winners.length > 0 && !!result && !winners.some((w) => w.name === hand.name)}
                  looking={looking === hand.name}
                  onLook={result && (() => setLooking(looking === hand.name ? null : hand.name))}
                  note={result?.trap && <TrapNote trap={result.trap} whose="their" className="mt-2" />}
                >
                  {spaces(hand.name, hand.cards)}
                </ShownRow>
              );
            })}
          </ul>

          {/* At the bottom, by your thumb, so they don't move as hands go in above. */}
          {others.length > 0 && (
            <div className="mt-auto pt-3">
              <p className="mb-1.5 text-[13px] font-semibold text-white/65">
                {draft.hands.length === 0 ? "Who's showing?" : "Anyone else?"}
              </p>
              <div className="flex flex-wrap gap-1.5">
                {others.map((p) => (
                  <button
                    key={p.name}
                    type="button"
                    onClick={() => change(addHand(draft, p.name))}
                    className={`inline-flex min-h-11 items-center gap-1.5 rounded-xl border py-1 pl-1.5 pr-2.5 text-sm font-bold shadow-[inset_0_1px_0_rgba(255,255,255,0.06),0_2px_0_rgba(0,0,0,0.45)] transition-colors active:translate-y-px ${
                      !target && draft.hands.length < 2
                        ? "border-[#7DFF62]/45 bg-[#7DFF62]/10 text-white hover:bg-[#7DFF62]/20"
                        : "border-white/10 bg-black/40 text-white/80 hover:border-white/25 hover:text-white"
                    }`}
                  >
                    <PlayerAvatar name={p.name} avatarUrl={p.avatar_url} size={28} />
                    {p.name}
                    <Plus size={14} strokeWidth={3} aria-hidden className="text-[#7DFF62]/80" />
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>

        <div className={DOCK}>
          <div className="mb-1.5 flex min-h-11 items-center gap-1.5">
            <p className="min-w-0 flex-1 truncate text-[15px] font-bold">{prompt}</p>
            {pickedCard ? (
              <>
                <DockButton onClick={() => change(draft)}>Keep it</DockButton>
                <DockButton danger onClick={() => change(removeCard(draft, picked))}>
                  Remove
                </DockButton>
              </>
            ) : (
              <>
                {copied && target && (
                  <DockButton onClick={() => change(fillRow(draft, target.row, copied))}>
                    {target.row === TABLE ? "Copy from Hand Helper" : "Copy my cards"}
                  </DockButton>
                )}
                {canStop && <DockButton onClick={() => change(onlyThese(draft, filling.name))}>That&apos;s all</DockButton>}
                {started ? (
                  <DockButton onClick={() => change(undoLast(draft))}>
                    <Undo2 size={14} aria-hidden /> Undo
                  </DockButton>
                ) : (
                  cleared && (
                    <DockButton
                      onClick={() => {
                        setCleared(null);
                        change(cleared);
                      }}
                    >
                      <Undo2 size={14} aria-hidden /> Bring it back
                    </DockButton>
                  )
                )}
              </>
            )}
          </div>
          {target ? (
            <SuitPicker usedKeys={takenKeys(draft, target)} openSuit={openSuit} onOpenSuit={setOpenSuit} onPick={pick} />
          ) : winners.length > 0 ? (
            <NextHandButton onClick={clear} />
          ) : (
            <p className="flex h-[60px] items-center justify-center gap-2 rounded-2xl border border-dashed border-white/15 bg-black/30 text-[15px] font-semibold text-white/75">
              <ArrowUp size={18} strokeWidth={3} aria-hidden className="text-[#7DFF62]" /> Tap a name
            </p>
          )}
        </div>
      </motion.div>
    </motion.div>,
    document.body,
  );
}

/** One player's cards, and what they add up to. Tap the name to light up the five that count. */
function ShownRow({
  hand,
  text,
  won,
  lost,
  looking,
  onLook,
  note,
  children,
}: {
  hand: ShownCards;
  /** Their best hand, once their cards are in. */
  text: string | null;
  won: boolean;
  lost: boolean;
  looking: boolean;
  onLook: (() => void) | undefined;
  note: ReactNode;
  children: ReactNode;
}) {
  const reduceMotion = !!useReducedMotion();
  const left = cardsLeft(hand);
  const started = cardsIn(hand.cards).length > 0;
  return (
    <motion.li
      layout={reduceMotion ? false : "position"}
      data-row={hand.name}
      initial={reduceMotion ? false : { opacity: 0, x: -16 }}
      animate={{ opacity: 1, x: 0 }}
      transition={{ type: "spring", damping: 24, stiffness: 320 }}
      className={`rounded-2xl border px-2.5 py-2 transition-[border-color,background-color] ${
        won
          ? "border-[#7DFF62]/50 bg-[#7DFF62]/[0.07]"
          : looking
            ? "border-white/30 bg-white/[0.06]"
            : "border-white/[0.08] bg-black/35"
      }`}
    >
      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={onLook}
          disabled={!onLook}
          aria-pressed={onLook ? looking : undefined}
          className="flex min-h-[54px] min-w-0 flex-1 flex-col justify-center text-left"
        >
          <span className="flex min-w-0 items-center gap-1 text-[15px] font-black leading-tight">
            <span className="truncate">{hand.name}</span>
            {won && <Crown size={14} fill="currentColor" aria-label="Winner" className="shrink-0 text-amber-300" />}
          </span>
          <span className={`text-[13px] leading-tight ${lost ? "text-white/60" : "text-white/80"}`}>
            {text ?? (left === 0 || !started ? "" : `${left} more to go`)}
          </span>
        </button>
        <span className="flex shrink-0 gap-[5px]">{children}</span>
      </div>
      {note}
    </motion.li>
  );
}
