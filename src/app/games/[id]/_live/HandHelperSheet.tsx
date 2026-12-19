"use client";

// HH1: a private, entirely client-side hand-strength helper for live games.
// Each player enters their OWN hole cards and the board privately, on their
// own device — nothing here ever touches Supabase, a realtime channel or
// localStorage: it's in-memory React state, gone the moment the live game
// page unloads. That's deliberate (confirmed with Toby): hole cards must
// never be visible to anyone else, and the board is on the table anyway, so
// there's no privacy loss in everyone just copying it down for themselves.
//
// HH3: the card-entry draft (variant/holeCards/boardCards) is lifted up and
// owned by LiveGameBoard, not this component — see HandHelperState below.
// Previously it lived in local useState here, which meant closing the sheet
// for any reason (even an accidental backdrop tap) threw away every card
// you'd entered, since LiveGameBoard mounts this component conditionally.
// Lifting it one level up keeps the exact same privacy guarantee (still
// nothing but in-memory state on this device) while surviving close/reopen.

import { useMemo, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { Crown, RotateCcw, Spade, Sparkles, X } from "lucide-react";
import PlayingCard from "./PlayingCard";
import CardPickerSheet from "./CardPickerSheet";
import ThreatCard from "./ThreatCard";
import {
  bestHand,
  boardThreats,
  cardKey,
  categoryName,
  computeOuts,
  HandCategory,
  type Card,
  type ThreatInfo,
  type Variant,
} from "@/lib/poker-hand";

const HOLE_COUNT: Record<Variant, number> = { omaha: 4, holdem: 2 };

/** The hand helper's card-entry draft, owned by the caller (LiveGameBoard) so it survives the sheet closing and reopening mid-hand. */
export interface HandHelperState {
  variant: Variant;
  holeCards: Card[];
  boardCards: Card[];
}

export function createHandHelperDraft(): HandHelperState {
  return { variant: "omaha", holeCards: [], boardCards: [] };
}

/** Visual tier per hand category, for the result badge — colour and icon get more dramatic as the hand gets stronger. */
const RESULT_TIER: Record<HandCategory, { color: string; Icon: typeof Spade }> = {
  [HandCategory.HighCard]: { color: "#9CA3AF", Icon: Spade },
  [HandCategory.Pair]: { color: "#9CA3AF", Icon: Spade },
  [HandCategory.TwoPair]: { color: "#39FF14", Icon: Spade },
  [HandCategory.ThreeOfAKind]: { color: "#39FF14", Icon: Sparkles },
  [HandCategory.Straight]: { color: "#22d3ee", Icon: Sparkles },
  [HandCategory.Flush]: { color: "#22d3ee", Icon: Sparkles },
  [HandCategory.FullHouse]: { color: "#fbbf24", Icon: Crown },
  [HandCategory.FourOfAKind]: { color: "#fbbf24", Icon: Crown },
  [HandCategory.StraightFlush]: { color: "#fbbf24", Icon: Crown },
};

function CardRow({
  title,
  cards,
  max,
  groups,
  onAdd,
  onRemoveLast,
}: {
  title: string;
  cards: Card[];
  max: number;
  /** Visual grouping under the slots, e.g. Omaha board's Flop/Turn/River. */
  groups?: { count: number; label: string }[];
  onAdd: () => void;
  onRemoveLast: () => void;
}) {
  const slots = Array.from({ length: max }, (_, i) => cards[i] ?? null);
  return (
    <div>
      <div className="text-[10px] font-black uppercase tracking-widest text-white/40 mb-1.5">{title}</div>
      <div className="flex gap-1.5">
        {slots.map((card, i) => {
          const isNextEmpty = card === null && i === cards.length;
          const isLastFilled = card !== null && i === cards.length - 1;
          const onClick = isNextEmpty ? onAdd : isLastFilled ? onRemoveLast : undefined;
          return (
            <PlayingCard
              key={i}
              card={card}
              onClick={onClick}
              dimmed={card === null && !isNextEmpty}
              label={
                card
                  ? isLastFilled
                    ? "Tap to remove"
                    : undefined
                  : isNextEmpty
                    ? `Add card ${i + 1}`
                    : undefined
              }
            />
          );
        })}
      </div>
      {groups && (
        <div className="flex gap-1.5 mt-1">
          {groups.map((g, i) => (
            <div
              key={i}
              className="text-[9px] font-bold uppercase tracking-wider text-white/25 text-center"
              style={{ width: g.count * 44 + (g.count - 1) * 6 }}
            >
              {g.label}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

/** Capped strength bar: fills to the current hand, caps at the board's ceiling tier, with a numbered marker per live threat. */
function StrengthMeter({
  current,
  ceiling,
  threats,
}: {
  current: HandCategory;
  ceiling: HandCategory;
  threats: ThreatInfo[];
}) {
  const reduceMotion = !!useReducedMotion();
  const atCeiling = ceiling === current;
  const fill = ceiling === 0 ? 1 : current / ceiling;
  const tierColor = RESULT_TIER[current].color;

  return (
    <div className="mt-4">
      <div className="flex items-center justify-between gap-2 text-[10px] font-black uppercase tracking-widest text-white/40 mb-2">
        <span>Where you stand</span>
        <span className="text-right">
          {atCeiling ? "You have the best possible hand" : `Board tops out at ${categoryName(ceiling)}`}
        </span>
      </div>
      <div className={`relative h-2.5 ${atCeiling ? "" : "mr-7"}`}>
        <div className="absolute inset-0 rounded-full bg-white/10" />
        <motion.div
          className="absolute inset-y-0 left-0 rounded-full"
          style={{ background: `linear-gradient(90deg, ${tierColor}99, ${tierColor})` }}
          initial={reduceMotion ? false : { width: 0 }}
          animate={{ width: `${fill * 100}%` }}
          transition={{ type: "spring", damping: 22, stiffness: 120 }}
        />
        {ceiling > 0 &&
          threats.map((t, i) => (
            <motion.div
              key={t.category}
              initial={reduceMotion ? false : { opacity: 0, scale: 0.4 }}
              animate={{ opacity: 1, scale: 1 }}
              transition={{ delay: reduceMotion ? 0 : 0.3 + i * 0.05, type: "spring", damping: 14, stiffness: 300 }}
              className="absolute top-1/2 -translate-y-1/2 h-4 w-4 rounded-full border-2 border-[#0E1117] flex items-center justify-center text-[8px] font-black"
              style={{
                left: `calc(${(t.category / ceiling) * 100}% - 8px)`,
                background: RESULT_TIER[t.category].color,
                color: "#0E1117",
              }}
            >
              {i + 1}
            </motion.div>
          ))}
        {!atCeiling && (
          <motion.div
            initial={reduceMotion ? false : { opacity: 0, scale: 0.4 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ delay: reduceMotion ? 0 : 0.4, type: "spring", damping: 12, stiffness: 300 }}
            className="absolute top-1/2 -translate-y-1/2 -right-7 h-5 w-5 rounded-full bg-[#fbbf24]/20 border border-[#fbbf24]/50 flex items-center justify-center"
          >
            <Crown size={11} className="text-[#fbbf24]" />
          </motion.div>
        )}
      </div>
    </div>
  );
}

function ThreatRow({ index, threat }: { index: number; threat: ThreatInfo }) {
  const reduceMotion = !!useReducedMotion();
  const color = RESULT_TIER[threat.category].color;
  return (
    <motion.div
      initial={reduceMotion ? false : { opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: reduceMotion ? 0 : index * 0.06 }}
      className="flex items-center gap-2.5 rounded-xl border p-2"
      style={{ borderColor: `${color}33`, background: `${color}0D` }}
    >
      <div
        className="h-5 w-5 rounded-full flex items-center justify-center text-[10px] font-black shrink-0"
        style={{ background: `${color}26`, color }}
      >
        {index + 1}
      </div>
      <div className="flex -space-x-2.5 shrink-0">
        {threat.cards.map((c, i) => (
          <ThreatCard
            key={i}
            slot={c}
            glow={`${color}40`}
            rotate={threat.cards.length > 1 ? (i === 0 ? -6 : 6) : 0}
          />
        ))}
      </div>
      <div className="min-w-0">
        <div className="text-xs font-black" style={{ color }}>
          {threat.label}
        </div>
        <div className="text-[11px] text-white/50 truncate">{threat.reason}</div>
      </div>
      <span
        className="ml-auto shrink-0 text-[9px] font-bold uppercase tracking-wider px-1.5 py-0.5 rounded-full bg-white/5 text-white/40"
      >
        {threat.likelihood}
      </span>
    </motion.div>
  );
}

export default function HandHelperSheet({
  draft,
  onDraftChange,
  onClose,
}: {
  draft: HandHelperState;
  onDraftChange: (next: HandHelperState) => void;
  onClose: () => void;
}) {
  const reduceMotion = !!useReducedMotion();
  const { variant, holeCards, boardCards } = draft;
  const [picker, setPicker] = useState<"hole" | "board" | null>(null);

  const holeMax = HOLE_COUNT[variant];
  const usedKeys = useMemo(
    () => new Set([...holeCards, ...boardCards].map(cardKey)),
    [holeCards, boardCards],
  );

  const setHoleCards = (next: Card[]) => onDraftChange({ ...draft, holeCards: next });
  const setBoardCards = (next: Card[]) => onDraftChange({ ...draft, boardCards: next });

  const switchVariant = (v: Variant) => {
    if (v === variant) return;
    onDraftChange({ variant: v, holeCards: [], boardCards: [] });
  };

  const reset = () => {
    onDraftChange({ ...draft, holeCards: [], boardCards: [] });
  };

  // River's down, so this hand is over for sure — safe to offer a confident
  // "start next hand" CTA instead of just a generic Reset (see HH3 above:
  // there's no app-level "new hand" event to detect this any earlier).
  const handComplete = boardCards.length === 5;
  const handReady = holeCards.length === holeMax && boardCards.length >= 3;
  const result = useMemo(() => {
    if (!handReady) return null;
    return bestHand(variant, holeCards, boardCards);
  }, [handReady, variant, holeCards, boardCards]);

  const outs = useMemo(() => {
    if (!handReady || boardCards.length === 5) return null;
    return computeOuts(variant, holeCards, boardCards).draws;
  }, [handReady, variant, holeCards, boardCards]);

  // HH4: "what could still beat me" — checked against this board's actual
  // texture, not just the abstract hand-category ladder. Useful at every
  // street including the river, unlike outs (nothing left to draw to there).
  const threats = useMemo(() => {
    if (!handReady) return null;
    return boardThreats(variant, holeCards, boardCards);
  }, [handReady, variant, holeCards, boardCards]);

  const missing = holeCards.length < holeMax
    ? `Enter your ${holeMax} hole card${holeMax > 1 ? "s" : ""}`
    : boardCards.length < 3
      ? "Waiting for the flop"
      : null;

  return (
    <>
      <motion.div
        role="dialog"
        aria-modal="true"
        aria-labelledby="hand-helper-title"
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        className="fixed inset-0 z-[100] bg-black/80 backdrop-blur-md flex items-end md:items-center justify-center md:p-6"
        onClick={onClose}
      >
        <motion.div
          initial={{ y: 40, opacity: 0.8 }}
          animate={{ y: 0, opacity: 1 }}
          exit={{ y: 40, opacity: 0 }}
          transition={{ type: "spring", damping: 28, stiffness: 320 }}
          onClick={(e) => e.stopPropagation()}
          className="w-full md:max-w-sm bg-[#0E1117] border border-white/10 rounded-t-3xl md:rounded-3xl p-5 pb-[calc(1.25rem+env(safe-area-inset-bottom))] shadow-[0_-10px_50px_rgba(0,0,0,0.6)] relative max-h-[90vh] overflow-y-auto"
        >
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="absolute top-3 right-3 text-white/50 hover:text-white inline-flex items-center justify-center w-11 h-11 rounded-md hover:bg-white/5 transition-colors"
          >
            <X size={20} />
          </button>

          <div className="flex items-center gap-3 pr-10">
            <div className="h-10 w-10 rounded-xl flex items-center justify-center shrink-0 border bg-[#39FF14]/10 border-[#39FF14]/30">
              <Spade size={20} className="text-[#39FF14]" />
            </div>
            <div>
              <h2 id="hand-helper-title" className="text-base font-black uppercase tracking-widest">
                Hand Helper
              </h2>
              <p className="text-[11px] text-white/50 mt-0.5">
                Private to this device — nobody else sees what you enter.
              </p>
            </div>
          </div>

          {/* Variant toggle */}
          <div className="mt-4 flex rounded-xl border border-white/10 bg-white/5 p-1">
            {(["omaha", "holdem"] as Variant[]).map((v) => (
              <button
                key={v}
                type="button"
                onClick={() => switchVariant(v)}
                className={`flex-1 py-1.5 rounded-lg text-xs font-black uppercase tracking-widest transition-colors ${
                  variant === v
                    ? "bg-[#39FF14]/15 text-[#39FF14]"
                    : "text-white/50 hover:text-white/80"
                }`}
              >
                {v === "omaha" ? "Omaha" : "Hold'em"}
              </button>
            ))}
          </div>

          <div className="mt-4 flex flex-col gap-4">
            <CardRow
              title="Your hole cards"
              cards={holeCards}
              max={holeMax}
              onAdd={() => setPicker("hole")}
              onRemoveLast={() => setHoleCards(holeCards.slice(0, -1))}
            />
            <CardRow
              title="Board"
              cards={boardCards}
              max={5}
              groups={[
                { count: 3, label: "Flop" },
                { count: 1, label: "Turn" },
                { count: 1, label: "River" },
              ]}
              onAdd={() => setPicker("board")}
              onRemoveLast={() => setBoardCards(boardCards.slice(0, -1))}
            />
          </div>

          {/* Result */}
          <div className="mt-5 pt-4 border-t border-white/10">
            <AnimatePresence mode="wait" initial={false}>
              {result ? (
                <motion.div
                  key={`${result.category}-${result.tiebreak.join(",")}`}
                  initial={reduceMotion ? false : { opacity: 0, y: 10, scale: 0.94 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={reduceMotion ? { opacity: 0 } : { opacity: 0, y: -6 }}
                  transition={{ type: "spring", damping: 20, stiffness: 280 }}
                  className="relative rounded-2xl border p-3 overflow-hidden"
                  style={{
                    borderColor: `${RESULT_TIER[result.category].color}40`,
                    background: `linear-gradient(135deg, ${RESULT_TIER[result.category].color}1F, rgba(255,255,255,0.02))`,
                  }}
                >
                  {!reduceMotion && (
                    <motion.div
                      aria-hidden
                      className="absolute inset-0 pointer-events-none"
                      initial={{ opacity: 0.6 }}
                      animate={{ opacity: 0 }}
                      transition={{ duration: 0.8 }}
                      style={{
                        background: `radial-gradient(circle at 18% 25%, ${RESULT_TIER[result.category].color}66, transparent 70%)`,
                      }}
                    />
                  )}
                  <div className="relative flex items-center gap-2">
                    <motion.div
                      initial={reduceMotion ? false : { scale: 0.4, rotate: -20 }}
                      animate={{ scale: 1, rotate: 0 }}
                      transition={{ type: "spring", damping: 12, stiffness: 300, delay: 0.04 }}
                      className="h-7 w-7 rounded-lg flex items-center justify-center shrink-0 border"
                      style={{
                        background: `${RESULT_TIER[result.category].color}1A`,
                        borderColor: `${RESULT_TIER[result.category].color}4D`,
                      }}
                    >
                      {(() => {
                        const { Icon } = RESULT_TIER[result.category];
                        return <Icon size={14} style={{ color: RESULT_TIER[result.category].color }} />;
                      })()}
                    </motion.div>
                    <div>
                      <div className="text-[10px] font-black uppercase tracking-widest text-white/40">
                        Your best hand
                      </div>
                      <div className="text-base font-black -mt-0.5" style={{ color: RESULT_TIER[result.category].color }}>
                        {categoryName(result.category)}
                      </div>
                    </div>
                  </div>
                  <div className="relative flex gap-1 mt-2.5">
                    {result.cards.map((card, i) => (
                      <motion.div
                        key={cardKey(card)}
                        initial={reduceMotion ? false : { opacity: 0, y: 8, rotate: -4 }}
                        animate={{ opacity: 1, y: 0, rotate: 0 }}
                        transition={{
                          delay: reduceMotion ? 0 : i * 0.05,
                          type: "spring",
                          damping: 16,
                          stiffness: 300,
                        }}
                      >
                        <ThreatCard
                          slot={{ rank: card.rank, suit: card.suit }}
                          glow={`${RESULT_TIER[result.category].color}40`}
                          marked={holeCards.some((h) => cardKey(h) === cardKey(card))}
                        />
                      </motion.div>
                    ))}
                  </div>
                  <div className="relative flex items-center gap-1.5 mt-2">
                    <span className="h-1.5 w-1.5 rounded-full bg-[#39FF14] shrink-0" style={{ boxShadow: "0 0 4px rgba(57,255,20,0.8)" }} />
                    <span className="text-[10px] text-white/35">your cards</span>
                  </div>
                </motion.div>
              ) : (
                <motion.div
                  key="missing"
                  initial={reduceMotion ? false : { opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  className="text-sm text-white/40"
                >
                  {missing}
                </motion.div>
              )}
            </AnimatePresence>

            {threats && (
              <>
                <StrengthMeter current={threats.current.category} ceiling={threats.ceiling} threats={threats.threats} />
                {threats.threats.length > 0 ? (
                  <div className="mt-4">
                    <div className="text-[10px] font-black uppercase tracking-widest text-white/40 mb-1.5">
                      Could lose to
                    </div>
                    <div className="flex flex-col gap-1.5">
                      {threats.threats.map((t, i) => (
                        <ThreatRow key={t.category} index={i} threat={t} />
                      ))}
                    </div>
                  </div>
                ) : (
                  <p className="mt-4 text-xs text-white/35">Nobody can beat this hand right now.</p>
                )}
              </>
            )}

            {outs && outs.length > 0 && (
              <div className="mt-3">
                <div className="text-[10px] font-black uppercase tracking-widest text-white/40 mb-1.5">
                  Drawing to
                </div>
                <div className="flex flex-wrap gap-1.5">
                  <AnimatePresence initial={false}>
                    {outs.map((draw) => (
                      <motion.span
                        key={draw.category}
                        layout
                        initial={reduceMotion ? false : { opacity: 0, scale: 0.8 }}
                        animate={{ opacity: 1, scale: 1 }}
                        exit={{ opacity: 0, scale: 0.8 }}
                        className="px-2.5 py-1 rounded-full text-xs font-bold bg-cyan-400/10 border border-cyan-400/30 text-cyan-300"
                      >
                        {draw.label}: {draw.outs} out{draw.outs === 1 ? "" : "s"}
                      </motion.span>
                    ))}
                  </AnimatePresence>
                </div>
              </div>
            )}

            {outs && outs.length === 0 && (
              <p className="mt-3 text-xs text-white/35">No cards left that improve this hand.</p>
            )}
          </div>

          {handComplete ? (
            <button
              type="button"
              onClick={reset}
              className="mt-4 w-full flex items-center justify-center gap-1.5 py-2.5 rounded-lg bg-[#39FF14]/15 hover:bg-[#39FF14]/25 border border-[#39FF14]/40 text-[#39FF14] text-xs font-black uppercase tracking-widest transition-colors"
            >
              <RotateCcw size={13} /> Start next hand
            </button>
          ) : (
            (holeCards.length > 0 || boardCards.length > 0) && (
              <button
                type="button"
                onClick={reset}
                className="mt-4 w-full flex items-center justify-center gap-1.5 py-2 rounded-lg bg-white/5 hover:bg-white/10 border border-white/10 text-white/60 text-xs font-bold uppercase tracking-widest transition-colors"
              >
                <RotateCcw size={13} /> Reset
              </button>
            )
          )}
        </motion.div>
      </motion.div>

      <AnimatePresence>
        {picker && (
          <CardPickerSheet
            title={picker === "hole" ? "Pick a hole card" : "Pick a board card"}
            usedKeys={usedKeys}
            onPick={(card) => {
              if (picker === "hole") setHoleCards([...holeCards, card]);
              else setBoardCards([...boardCards, card]);
              setPicker(null);
            }}
            onClose={() => setPicker(null)}
          />
        )}
      </AnimatePresence>
    </>
  );
}
