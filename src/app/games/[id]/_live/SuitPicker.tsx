"use client";

// The Hand Helper's four suit buttons, and the two ways to pick a card with them:
//  1. Hold-and-slide (the fast path): press a suit and, still holding, slide
//     up. A fanned column of that suit's 13 ranks rises out of the button;
//     the rank under your finger is highlighted (and magnified beside the
//     column, since your finger is covering it). Let go on a rank to pick
//     it; slide back down onto the suit row (or well off to the side) and
//     let go to cancel.
//  2. Tap (the fallback, and the keyboard path): a plain tap — or Enter /
//     Space on a focused suit button — opens that suit's 13 cards as ordinary
//     buttons. The sheet leaves them open while there's more of the same stage
//     to fill, so the next card of that suit is a single tap.
//
// Render this inside a `relative` box: the 13 cards rise from the top edge of
// that box, over whatever is above, so the suits never move under your thumb.
//
// The flyout is portalled to <body> with fixed positioning so it can use the
// whole height of the screen above the sheet and is never clipped by the
// sheet. Its row height is worked out once at the start of each gesture from
// the room above the pressed button, so all 13 ranks always fit on screen.

import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { motion, AnimatePresence, useReducedMotion } from "framer-motion";
import { Club, Diamond, Heart, Spade } from "lucide-react";
import { cardKey, rankLabel, suitSymbol, type Card, type Suit } from "@/lib/poker-hand";
import PlayingCard from "@/components/PlayingCard";

// Ascending — 2 through Ace — matching how ranks read everywhere else in
// this UI. (poker-hand.ts's own rank numbers are unaffected: 14 still means
// Ace there, this is purely display order.)
const RANKS = [2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14];
const RED_SUITS = new Set<Suit>(["h", "d"]);

const SUIT_INFO: Record<Suit, { name: string; Icon: typeof Spade; color: string; glow: string }> = {
  s: { name: "Spades", Icon: Spade, color: "#e8eaf0", glow: "rgba(232,234,240,0.35)" },
  c: { name: "Clubs", Icon: Club, color: "#22d3ee", glow: "rgba(34,211,238,0.35)" },
  h: { name: "Hearts", Icon: Heart, color: "#e24d6a", glow: "rgba(226,77,106,0.4)" },
  d: { name: "Diamonds", Icon: Diamond, color: "#e24d6a", glow: "rgba(226,77,106,0.4)" },
};
const SUIT_ORDER: Suit[] = ["s", "h", "d", "c"];

// Gesture tuning.
/** Movement (px) under which a press+release still counts as a tap. */
const TAP_SLOP = 8;
/** Hold this long (ms) without moving and the flyout appears anyway. */
const HOLD_MS = 170;
/** Row height bounds (px). Actual height = room above the button / 13, clamped. */
const MAX_ITEM_H = 42;
const MIN_ITEM_H = 22;
/** Gap between the top of the suit button and the bottom of the flyout. */
const FLYOUT_GAP = 8;
/** Space kept clear above the flyout at the top of the screen. */
const TOP_MARGIN = 12;
/** How far (px) the finger can drift sideways off the column and still pick. */
const SIDE_SLACK = 28;

type Drag = {
  suit: Suit;
  pointerId: number;
  startX: number;
  startY: number;
  /** Flyout geometry, in viewport px, fixed for the whole gesture. */
  left: number;
  width: number;
  bottom: number;
  itemH: number;
  /** False until the finger moves or holds — a quick tap never shows the flyout. */
  active: boolean;
  moved: boolean;
  /** Index into RANKS, always clamped to the list. */
  hover: number;
  /** Finger is back on the suit row / off to the side: letting go cancels. */
  cancel: boolean;
};

function hitTest(d: Drag, x: number, y: number): { hover: number; cancel: boolean } {
  const raw = Math.floor((d.bottom - y) / d.itemH);
  const hover = Math.max(0, Math.min(RANKS.length - 1, raw));
  const belowList = y > d.bottom;
  const offSide = x < d.left - SIDE_SLACK || x > d.left + d.width + SIDE_SLACK;
  return { hover, cancel: belowList || offSide };
}

export default function SuitPicker({
  usedKeys,
  openSuit,
  onOpenSuit,
  onPick,
}: {
  /** Cards already in another space. */
  usedKeys: Set<string>;
  /** The suit whose 13 cards are showing. */
  openSuit: Suit | null;
  onOpenSuit: (suit: Suit | null) => void;
  onPick: (card: Card) => void;
}) {
  const reduceMotion = !!useReducedMotion();
  const [drag, setDragState] = useState<Drag | null>(null);
  const dragRef = useRef<Drag | null>(null);
  const holdTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  // Set when a hold-drag gesture ends, so the click the browser fires
  // afterwards on the suit button doesn't also toggle the inline grid.
  const suppressClick = useRef(false);
  const focusGridOnOpen = useRef(false);
  const setDrag = useCallback((d: Drag | null) => {
    dragRef.current = d;
    setDragState(d);
  }, []);

  const clearHold = () => {
    if (holdTimer.current) clearTimeout(holdTimer.current);
    holdTimer.current = null;
  };
  useEffect(() => clearHold, []);

  // Keyboard users opening a suit land on its first free card.
  const gridRef = useCallback((el: HTMLDivElement | null) => {
    if (!el || !focusGridOnOpen.current) return;
    focusGridOnOpen.current = false;
    el.querySelector<HTMLButtonElement>("button:not([disabled])")?.focus();
  }, []);

  const isUsed = (rank: number, suit: Suit) => usedKeys.has(cardKey({ rank, suit }));

  const buzz = () => {
    if (typeof navigator !== "undefined" && "vibrate" in navigator) navigator.vibrate?.(4);
  };

  const onPointerDown = (suit: Suit) => (e: React.PointerEvent<HTMLButtonElement>) => {
    if (e.pointerType === "mouse" && e.button !== 0) return;
    suppressClick.current = false;
    const rect = e.currentTarget.getBoundingClientRect();
    const room = rect.top - FLYOUT_GAP - TOP_MARGIN;
    const itemH = Math.max(MIN_ITEM_H, Math.min(MAX_ITEM_H, Math.floor(room / RANKS.length)));
    const width = Math.max(rect.width, 64);
    // Capture so the move/up events keep coming to this button wherever the
    // finger goes (try/catch: synthetic events have no capturable pointer).
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {}
    const d: Drag = {
      suit,
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      left: rect.left + rect.width / 2 - width / 2,
      width,
      bottom: rect.top - FLYOUT_GAP,
      itemH,
      active: false,
      moved: false,
      hover: 0,
      cancel: true,
    };
    setDrag(d);
    clearHold();
    holdTimer.current = setTimeout(() => {
      const cur = dragRef.current;
      if (cur && cur.pointerId === d.pointerId && !cur.active) setDrag({ ...cur, active: true });
    }, HOLD_MS);
  };

  const onPointerMove = (e: React.PointerEvent<HTMLButtonElement>) => {
    const d = dragRef.current;
    if (!d || d.pointerId !== e.pointerId) return;
    const moved = d.moved || Math.hypot(e.clientX - d.startX, e.clientY - d.startY) > TAP_SLOP;
    if (!moved) return;
    const { hover, cancel } = hitTest(d, e.clientX, e.clientY);
    if (d.active && d.moved && hover === d.hover && cancel === d.cancel) return;
    if (!cancel && (hover !== d.hover || d.cancel)) buzz();
    clearHold();
    setDrag({ ...d, active: true, moved: true, hover, cancel });
  };

  const endGesture = (e: React.PointerEvent<HTMLButtonElement>, commit: boolean) => {
    const d = dragRef.current;
    if (!d || d.pointerId !== e.pointerId) return;
    clearHold();
    setDrag(null);
    // A press with no real movement is a tap: let the click handler open the
    // inline grid, even if the flyout had started to show from holding.
    if (!d.moved) return;
    suppressClick.current = true;
    if (!commit) return;
    const { hover, cancel } = hitTest(d, e.clientX, e.clientY);
    const rank = RANKS[hover];
    if (!cancel && !isUsed(rank, d.suit)) onPick({ rank, suit: d.suit });
  };

  const onSuitClick = (suit: Suit) => (e: React.MouseEvent<HTMLButtonElement>) => {
    if (suppressClick.current) {
      suppressClick.current = false;
      return;
    }
    // detail === 0 means keyboard (Enter/Space) activation.
    focusGridOnOpen.current = e.detail === 0;
    onOpenSuit(openSuit === suit ? null : suit);
  };

  const flyout = drag?.active ? <Flyout drag={drag} usedKeys={usedKeys} reduceMotion={reduceMotion} /> : null;

  return (
    <>
      <AnimatePresence initial={false}>
        {openSuit && (
          <motion.div
            key={openSuit}
            id="suit-picker-ranks"
            ref={gridRef}
            role="group"
            aria-label={SUIT_INFO[openSuit].name}
            initial={reduceMotion ? { opacity: 0 } : { opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            exit={reduceMotion ? { opacity: 0 } : { opacity: 0, y: 16 }}
            transition={{ duration: 0.16, ease: "easeOut" }}
            // gap-x-1 keeps all 7 "md" cards (44px) inside the rail at 375px.
            className="absolute inset-x-0 bottom-full grid grid-cols-7 place-items-center gap-x-1 gap-y-2 border-t border-white/10 bg-[linear-gradient(180deg,rgba(10,24,15,0.97),#08120c)] px-3 pt-3 pb-2.5 shadow-[0_-16px_30px_rgba(0,0,0,0.55)]"
          >
            {RANKS.map((rank) => {
              const card: Card = { rank, suit: openSuit };
              const used = isUsed(rank, openSuit);
              const name = `${rankLabel(rank)} of ${SUIT_INFO[openSuit].name}`;
              return (
                <PlayingCard
                  key={rank}
                  card={card}
                  size="md"
                  still
                  disabled={used}
                  onClick={used ? undefined : () => onPick(card)}
                  label={used ? `${name}, already used` : name}
                />
              );
            })}
          </motion.div>
        )}
      </AnimatePresence>

      <div className="grid grid-cols-4 gap-2">
        {SUIT_ORDER.map((s) => {
          const { name, Icon, color, glow } = SUIT_INFO[s];
          const open = openSuit === s;
          const lit = open || (drag?.suit === s && drag.active);
          return (
            <button
              key={s}
              type="button"
              onPointerDown={onPointerDown(s)}
              onPointerMove={onPointerMove}
              onPointerUp={(e) => endGesture(e, true)}
              onPointerCancel={(e) => endGesture(e, false)}
              onClick={onSuitClick(s)}
              onContextMenu={(e) => e.preventDefault()}
              aria-expanded={open}
              aria-controls={open ? "suit-picker-ranks" : undefined}
              aria-label={name}
              // touch-action: none is scoped to these buttons only, so the
              // drag never scrolls the page — but the rest of the page still can.
              className="relative flex h-[60px] items-center justify-center rounded-2xl border select-none transition-[background-color,border-color,box-shadow,transform] duration-150 active:scale-[0.97] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#39FF14]/60 [touch-action:none] [-webkit-touch-callout:none] [-webkit-tap-highlight-color:transparent]"
              // Look only: resting = a raised chip-tray key with a bottom
              // ledge; lit = sunk into the felt, rimmed and glowing in its
              // suit colour. No transform here, so the geometry the gesture
              // measures is unaffected.
              style={{
                background: lit
                  ? `radial-gradient(ellipse at 50% 35%, ${glow}, rgba(0,0,0,0.55) 80%)`
                  : "linear-gradient(180deg, rgba(255,255,255,0.07), rgba(0,0,0,0.35))",
                borderColor: lit ? color : "rgba(255,255,255,0.1)",
                boxShadow: lit
                  ? `inset 0 2px 6px rgba(0,0,0,0.6), 0 0 22px ${glow}`
                  : "inset 0 1px 0 rgba(255,255,255,0.08), 0 4px 0 rgba(0,0,0,0.5)",
              }}
            >
              <Icon size={30} style={{ color }} fill={color} strokeWidth={1} aria-hidden />
            </button>
          );
        })}
      </div>

      {/* Only ever rendered client-side (it opens from a tap), so document exists. */}
      {typeof document !== "undefined" && createPortal(<AnimatePresence>{flyout}</AnimatePresence>, document.body)}
    </>
  );
}

/**
 * The fanned column of ranks that rises out of a held suit button, plus a
 * magnified preview of the highlighted card beside it (the finger covers the
 * row itself). Pointer-only and aria-hidden: the inline grid is the
 * accessible path to the same choice.
 */
function Flyout({ drag, usedKeys, reduceMotion }: { drag: Drag; usedKeys: Set<string>; reduceMotion: boolean }) {
  const { suit, left, width, bottom, itemH, hover, cancel } = drag;
  const red = RED_SUITS.has(suit);
  const ink = red ? "#c81e3e" : "#14171c";
  const height = itemH * RANKS.length;
  const hoverUsed = usedKeys.has(cardKey({ rank: RANKS[hover], suit }));

  // Preview card goes on whichever side of the column has more room.
  const vw = typeof window !== "undefined" ? window.innerWidth : 375;
  const previewOnRight = left + width / 2 < vw / 2;
  const previewW = 56; // PlayingCard "lg"
  const previewH = 78;
  const rowCenter = bottom - (hover + 0.5) * itemH;
  const previewTop = Math.max(8, rowCenter - previewH / 2);
  const previewLeft = previewOnRight ? left + width + 14 : left - previewW - 14;
  const fontSize = Math.round(Math.min(17, itemH * 0.5));

  return (
    <motion.div
      key="flyout"
      aria-hidden
      className="fixed inset-0 z-[120] pointer-events-none"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0, transition: { duration: 0.12 } }}
    >
      <motion.div
        className="absolute rounded-xl p-[3px] bg-[#0E1117]/90 backdrop-blur-xl border border-white/10 shadow-[0_10px_40px_rgba(0,0,0,0.7)]"
        style={{ left: left - 3, top: bottom - height - 3, width: width + 6, height: height + 6, transformOrigin: "bottom center" }}
        initial={reduceMotion ? false : { scaleY: 0.2, opacity: 0 }}
        animate={{ scaleY: 1, opacity: 1 }}
        transition={{ type: "spring", damping: 24, stiffness: 420 }}
      >
        {/* Rows are laid out bottom-up (2 nearest the button, Ace at the top). */}
        <div className="relative w-full h-full flex flex-col-reverse">
          {RANKS.map((rank, i) => {
            const used = usedKeys.has(cardKey({ rank, suit }));
            const active = i === hover;
            return (
              <div key={rank} className="relative shrink-0 px-[2px] py-[1.5px]" style={{ height: itemH }}>
                <motion.div
                  className="h-full rounded-[6px] flex items-center justify-between px-2.5 font-black leading-none"
                  animate={{
                    scale: active && !cancel ? 1.1 : 1,
                    x: active && !cancel ? (previewOnRight ? 4 : -4) : 0,
                  }}
                  transition={{ type: "spring", damping: 22, stiffness: 600 }}
                  style={{
                    fontSize,
                    color: ink,
                    background: "linear-gradient(160deg, #fdfdf9 0%, #e4e4dc 55%, #d8d8cf 100%)",
                    border: "1px solid rgba(0,0,0,0.2)",
                    opacity: used ? 0.28 : active && cancel ? 0.7 : 1,
                    textDecoration: used ? "line-through" : undefined,
                    boxShadow: active
                      ? cancel
                        ? "0 0 0 2px rgba(255,255,255,0.35)"
                        : used
                          ? "0 0 0 2px rgba(226,77,106,0.8)"
                          : "0 0 0 2px #39FF14, 0 0 18px rgba(57,255,20,0.55)"
                      : "0 1px 2px rgba(0,0,0,0.35)",
                    zIndex: active ? 1 : 0,
                    position: "relative",
                  }}
                >
                  <span>{rankLabel(rank)}</span>
                  <span style={{ fontSize: fontSize * 0.9 }}>{suitSymbol(suit)}</span>
                </motion.div>
              </div>
            );
          })}
        </div>
      </motion.div>

      {/* Magnified preview of the highlighted rank — or a cancel hint. */}
      <motion.div
        className="absolute flex flex-col items-center gap-1"
        style={{ left: previewLeft, width: previewW }}
        initial={false}
        animate={{ top: previewTop }}
        transition={reduceMotion ? { duration: 0 } : { type: "spring", damping: 30, stiffness: 700 }}
      >
        {cancel ? (
          <span className="mt-6 whitespace-nowrap text-[10px] font-black uppercase tracking-widest text-white/60">
            {drag.moved ? "Cancel" : "Slide up"}
          </span>
        ) : (
          <>
            <PlayingCard card={{ rank: RANKS[hover], suit }} size="lg" still disabled={hoverUsed} />
            <span
              className={`whitespace-nowrap text-[9px] font-black uppercase tracking-widest ${hoverUsed ? "text-[#e24d6a]" : "text-[#39FF14]"}`}
            >
              {hoverUsed ? "In use" : "Let go"}
            </span>
          </>
        )}
      </motion.div>
    </motion.div>
  );
}
