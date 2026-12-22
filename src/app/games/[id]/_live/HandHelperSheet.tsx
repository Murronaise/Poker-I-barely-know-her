"use client";

// The Hand Helper: put in your own cards and the table's, and it says what you
// have, how likely it is to win, and what might beat it.
//
// Privacy (agreed with Toby): nobody else must ever see your cards. Everything
// here is in-memory state on this phone, gone when the page closes. Nothing is
// saved, sent or put in local storage. The cards belong to whoever opens the
// sheet (LiveGameBoard for the host, LiveSpectatorBoard for players), so closing
// it mid-hand doesn't lose them.
//
// The cards and what comes next are in handHelper.ts, the poker in poker-hand.ts
// and the win chance in poker-odds.ts, all tested.

import { useEffect, useMemo, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { motion, useReducedMotion } from "framer-motion";
import { ArrowLeftRight, Eye, EyeOff, Minus, Plus, Undo2, X } from "lucide-react";
import {
  bestHand,
  boardThreats,
  cardKey,
  describeHand,
  HandCategory,
  layOut,
  omahaTrap,
  rankLabel,
  rankWord,
  suitSymbol,
  type Card,
  type Suit,
} from "@/lib/poker-hand";
import { MAX_OPPONENTS, startOdds, type HandChance, type Odds, type OddsInput } from "@/lib/poker-odds";
import PlayingCard from "./PlayingCard";
import SuitPicker from "./SuitPicker";
import {
  cardAt,
  cardsIn,
  describeSpace,
  HOLE_CARDS,
  nextEmpty,
  nextHand,
  opponentsIn,
  placeCard,
  removeCard,
  sameSpace,
  stageOf,
  switchVariant,
  takenKeys,
  undoLast,
  type HandHelperState,
  type Space,
} from "./handHelper";

const SUIT_WORDS: Record<Suit, string> = { s: "spades", h: "hearts", d: "diamonds", c: "clubs" };
const cardName = (card: Card) => `${rankWord(card.rank)} of ${SUIT_WORDS[card.suit]}`;

/** Each type of hand mid-sentence, and what to call one that beats yours when you have the same type. */
const HAND_WORDS: Record<HandCategory, { plain: string; better: string }> = {
  [HandCategory.HighCard]: { plain: "a high card", better: "a higher card" },
  [HandCategory.Pair]: { plain: "a pair", better: "a bigger pair" },
  [HandCategory.TwoPair]: { plain: "two pair", better: "a better two pair" },
  [HandCategory.ThreeOfAKind]: { plain: "three of a kind", better: "a better three of a kind" },
  [HandCategory.Straight]: { plain: "a straight", better: "a higher straight" },
  [HandCategory.Flush]: { plain: "a flush", better: "a higher flush" },
  [HandCategory.FullHouse]: { plain: "a full house", better: "a bigger full house" },
  [HandCategory.FourOfAKind]: { plain: "four of a kind", better: "a bigger four of a kind" },
  [HandCategory.StraightFlush]: { plain: "a straight flush", better: "a higher straight flush" },
};

const percent = (x: number) =>
  x > 0 && x < 0.01 ? "<1%" : x < 1 && x > 0.99 ? ">99%" : `${Math.round(x * 100)}%`;

const PILL =
  "inline-flex min-h-10 items-center gap-1.5 rounded-xl border px-2.5 text-[13px] font-bold transition-colors active:translate-y-px";
const PILL_OFF =
  "border-white/10 bg-black/40 text-white/75 shadow-[inset_0_1px_0_rgba(255,255,255,0.06),0_2px_0_rgba(0,0,0,0.45)] hover:border-white/25 hover:text-white";
const PILL_ON = "border-[#39FF14]/50 bg-[#39FF14]/10 text-[#39FF14] shadow-[inset_0_2px_5px_rgba(0,0,0,0.5)]";

// ---- The win chance ---------------------------------------------------------

/** 4,000 deals in all, a slice at a time so a slow phone never freezes. */
const SLICE = 400;
const SLICES = 10;

type Answer = { key: string; own: string; mine: HandCategory | null; odds: Odds };
const ownKey = (q: OddsInput) => `${q.variant} ${q.hole.map(cardKey).join(" ")}`;

/**
 * Works the odds out in the background and stops as soon as the cards change.
 * Until the new answer is in, the last one for the same hand is returned with
 * `fresh: false`, so the number dims for a moment instead of blinking out.
 */
function useOdds(question: OddsInput | null): (Answer & { fresh: boolean }) | null {
  const key = question && JSON.stringify(question);
  const [answer, setAnswer] = useState<Answer | null>(null);

  useEffect(() => {
    if (!key) return;
    const asked = JSON.parse(key) as OddsInput;
    const run = startOdds(asked);
    const own = ownKey(asked);
    const mine = asked.board.length >= 3 ? bestHand(asked.variant, asked.hole, asked.board).category : null;
    let slice = 0;
    let timer = window.setTimeout(function next() {
      const odds = run.deal(SLICE);
      slice++;
      // Shown three times rather than ten, so the number settles instead of flickering.
      if (slice === 1 || slice === 3 || slice === SLICES) setAnswer({ key, own, mine, odds });
      if (slice < SLICES) timer = window.setTimeout(next, 0);
    }, 0);
    return () => window.clearTimeout(timer);
  }, [key]);

  if (!question || !answer || answer.own !== ownKey(question)) return null;
  return { ...answer, fresh: answer.key === key };
}

/** The big percentage. A matter of taste at a friendly game: take this out and the rest still works. */
function WinChance({
  win,
  fresh,
  opponents,
  onOpponents,
}: {
  win: number | null;
  fresh: boolean;
  opponents: number;
  onOpponents: (n: number) => void;
}) {
  const reduceMotion = !!useReducedMotion();
  const step =
    "inline-flex h-11 w-11 items-center justify-center text-[#39FF14] transition-colors hover:bg-white/5 active:bg-white/10 disabled:text-white/25";
  return (
    <div className="mt-3">
      <div className="flex items-center gap-2.5">
        <strong
          className={`text-[31px] font-black leading-none tracking-tight tabular-nums transition-opacity ${fresh ? "" : "opacity-50"}`}
        >
          {win === null ? "…" : percent(win)}
        </strong>
        <span className="text-sm leading-tight text-white/65">
          chance
          <br />
          to win
        </span>
        <div
          role="group"
          aria-label="Other players in the hand"
          className="ml-auto flex items-center overflow-hidden rounded-xl border border-white/10 bg-black/40 shadow-[inset_0_2px_5px_rgba(0,0,0,0.5)]"
        >
          <button
            type="button"
            aria-label="One fewer"
            disabled={opponents <= 1}
            onClick={() => onOpponents(opponents - 1)}
            className={step}
          >
            <Minus size={18} strokeWidth={3} aria-hidden />
          </button>
          <span className="min-w-[4.25rem] whitespace-nowrap text-center text-sm font-bold tabular-nums">
            {opponents} other{opponents === 1 ? "" : "s"}
          </span>
          <button
            type="button"
            aria-label="One more"
            disabled={opponents >= MAX_OPPONENTS}
            onClick={() => onOpponents(opponents + 1)}
            className={step}
          >
            <Plus size={18} strokeWidth={3} aria-hidden />
          </button>
        </div>
      </div>
      <div
        aria-hidden
        className="mt-2 h-2.5 overflow-hidden rounded-full border border-white/[0.06] bg-black/55 shadow-[inset_0_2px_4px_rgba(0,0,0,0.7)]"
      >
        <motion.div
          className="h-full rounded-full bg-[linear-gradient(90deg,#22d3ee,#39FF14)] shadow-[0_0_10px_rgba(57,255,20,0.45)]"
          initial={{ width: 0 }}
          animate={{ width: `${(win ?? 0) * 100}%` }}
          transition={reduceMotion ? { duration: 0 } : { type: "spring", damping: 26, stiffness: 160 }}
        />
      </div>
    </div>
  );
}

// ---- The answer -------------------------------------------------------------

/** "Someone may have: A flush 12%, a straight 8%". Three at most, and nothing under 1%. */
function Chances({
  title,
  chances,
  mine,
  fresh,
}: {
  title: string;
  chances: HandChance[];
  mine: HandCategory;
  fresh: boolean;
}) {
  const shown = chances.filter((c) => c.chance >= 0.01).slice(0, 3);
  if (shown.length === 0) return null;
  return (
    <p className={`mt-2.5 text-[15px] leading-snug transition-opacity ${fresh ? "" : "opacity-50"}`}>
      <span className="block text-[13px] font-semibold text-white/60">{title}</span>
      {shown.map(({ category, chance }, i) => {
        const words = HAND_WORDS[category][category === mine ? "better" : "plain"];
        return (
          <span key={category}>
            {i > 0 && ", "}
            <span className="whitespace-nowrap">
              {i === 0 ? words[0].toUpperCase() + words.slice(1) : words}{" "}
              <b className="font-black tabular-nums">{percent(chance)}</b>
            </span>
          </span>
        );
      })}
    </p>
  );
}

const OWN_CARDS_USED = ["none", "only one", "two", "three", "all four"];

function AnswerPanel({
  state,
  opponents,
  onOpponents,
}: {
  state: HandHelperState;
  opponents: number;
  onOpponents: (n: number) => void;
}) {
  const reduceMotion = !!useReducedMotion();
  const own = cardsIn(state.hole);
  const onTable = cardsIn(state.board);
  const size = HOLE_CARDS[state.variant];
  const ready = own.length === size;
  // One or two cards of the flop don't say anything yet.
  const board = onTable.length >= 3 ? onTable : [];
  const answer = useOdds(ready ? { variant: state.variant, hole: own, board, opponents } : null);

  const hand = useMemo(() => {
    const mine = cardsIn(state.hole);
    const table = cardsIn(state.board);
    if (mine.length < HOLE_CARDS[state.variant] || table.length < 3) return null;
    const value = bestHand(state.variant, mine, table);
    return {
      value,
      cards: layOut(value),
      own: new Set(mine.map(cardKey)),
      trap: state.variant === "omaha" ? omahaTrap(mine, table) : null,
      unbeatable: boardThreats(state.variant, mine, table).threats.length === 0,
    };
  }, [state]);

  if (!ready) {
    const left = size - own.length;
    return (
      <div className="flex min-h-[9.5rem] flex-col items-center justify-center gap-1.5 rounded-2xl border border-dashed border-white/15 bg-black/30 px-4 py-4 text-center shadow-[inset_0_2px_6px_rgba(0,0,0,0.5)]">
        <p className="text-base font-bold">
          {own.length === 0
            ? `Put your own ${size === 4 ? "four" : "two"} cards in first`
            : `${left} more of your own card${left === 1 ? "" : "s"} to go`}
        </p>
        <p className="text-sm text-white/65">Only you see them, and nothing is saved.</p>
        <p className="text-sm text-white/65">Tap a suit, then the card. Or hold a suit and slide up.</p>
      </div>
    );
  }

  const headline = hand ? describeHand(hand.value) : "Before the flop";
  const river = onTable.length === 5;
  return (
    <div className="min-h-[9.5rem]">
      <div aria-live="polite">
        <motion.p
          key={headline}
          initial={reduceMotion ? false : { opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ type: "spring", damping: 22, stiffness: 320 }}
          className="text-[23px] font-black leading-tight"
        >
          {headline}
        </motion.p>
      </div>

      {hand && (
        <div className="mt-2 flex items-center gap-1.5">
          {hand.cards.map((card, i) => (
            <motion.span
              key={cardKey(card)}
              initial={reduceMotion ? false : { opacity: 0, y: 12, rotate: -5 }}
              animate={{ opacity: 1, y: 0, rotate: 0 }}
              transition={{ delay: reduceMotion ? 0 : i * 0.04, type: "spring", damping: 16, stiffness: 300 }}
            >
              <PlayingCard
                card={card}
                size="mini"
                still
                label={hand.own.has(cardKey(card)) ? `${cardName(card)}, yours` : cardName(card)}
                className={hand.own.has(cardKey(card)) ? "ring-[2.5px] ring-[#39FF14]" : ""}
              />
            </motion.span>
          ))}
          <span className="ml-1.5 text-[13px] leading-tight text-white/65">
            <b className="block font-black text-[#39FF14]">Green</b>
            is yours
          </span>
        </div>
      )}

      {hand?.trap && (
        <motion.p
          initial={reduceMotion ? false : { opacity: 0, scale: 0.97 }}
          animate={{ opacity: 1, scale: 1 }}
          className="mt-2.5 rounded-xl border border-amber-400/45 bg-amber-400/10 px-3 py-2 text-sm leading-snug text-white/85"
        >
          <b className="font-black text-amber-300">
            Looks like {HAND_WORDS[hand.trap.category].plain}, but isn&apos;t.
          </b>{" "}
          It would use {OWN_CARDS_USED[hand.trap.ownCards]} of your own cards. In Omaha it&apos;s always exactly two.
        </motion.p>
      )}

      <WinChance
        win={answer?.odds.win ?? null}
        fresh={answer?.fresh ?? false}
        opponents={opponents}
        onOpponents={onOpponents}
      />

      {!hand && (
        <p className="mt-2 text-sm text-white/65">
          An average hand wins {Math.round(100 / (opponents + 1))}% of the time here.
        </p>
      )}
      {hand?.unbeatable && (
        <p className="mt-2.5 text-[15px] font-bold text-[#39FF14]">
          {river ? "Nobody can beat this." : "Nobody can beat this right now."}
        </p>
      )}
      {hand && !hand.unbeatable && answer && answer.mine !== null && (
        answer.odds.ahead.some((c) => c.chance >= 0.01) ? (
          <Chances title="Someone may have" chances={answer.odds.ahead} mine={answer.mine} fresh={answer.fresh} />
        ) : (
          <p className="mt-2.5 text-[15px] text-white/75">Only very rare hands beat this.</p>
        )
      )}
      {hand && !river && answer && answer.mine !== null && (
        <Chances
          title={onTable.length === 3 ? "You could still get, by the river" : "You could still get"}
          chances={answer.odds.improve}
          mine={answer.mine}
          fresh={answer.fresh}
        />
      )}
    </div>
  );
}

// ---- The cards --------------------------------------------------------------

function CardSpace({
  card,
  covered,
  selected,
  label,
  onClick,
  className,
}: {
  card: Card | null;
  covered: boolean;
  selected: boolean;
  label: string;
  onClick?: () => void;
  className?: string;
}) {
  const reduceMotion = !!useReducedMotion();
  const ring = !selected ? "" : card ? "ring-2 ring-[#39FF14] ring-offset-2 ring-offset-[#0b1710]" : "ring-2 ring-[#39FF14]";
  return (
    <motion.span
      // A new card is a new element, so it drops in with its face already
      // showing, or already face down if you're covered.
      key={card ? cardKey(card) : "empty"}
      initial={reduceMotion || !card ? false : { y: -14, rotate: -7 }}
      animate={{ y: 0, rotate: 0 }}
      transition={{ type: "spring", damping: 14, stiffness: 420 }}
      className={`relative inline-flex shrink-0 [perspective:400px] ${className ?? ""}`}
    >
      <PlayingCard card={card} size="slot" still onClick={onClick} dimmed={!card && !onClick} label={label} className={ring} />
      {card && (
        <motion.span
          aria-hidden
          initial={false}
          animate={reduceMotion ? { opacity: covered ? 1 : 0 } : { rotateY: covered ? 0 : 90 }}
          transition={{ duration: reduceMotion ? 0 : 0.16, ease: "easeOut" }}
          className="pointer-events-none absolute inset-0 rounded-[8px] border-[3px] border-[#e9efe9] bg-[repeating-linear-gradient(45deg,#14532d_0_5px,#0f3f22_5px_10px)] shadow-[0_2px_0_rgba(0,0,0,0.45)]"
        />
      )}
    </motion.span>
  );
}

function DockButton({ onClick, danger, children }: { onClick: () => void; danger?: boolean; children: ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`${PILL} shrink-0 ${danger ? "border-red-500/35 bg-red-500/10 text-red-300 hover:bg-red-500/20" : PILL_OFF}`}
    >
      {children}
    </button>
  );
}

export default function HandHelperSheet({
  draft,
  onDraftChange,
  playersIn,
  onClose,
}: {
  draft: HandHelperState;
  onDraftChange: (next: HandHelperState) => void;
  /** Players still at the table, you included: who the win chance is worked out against. */
  playersIn: number;
  onClose: () => void;
}) {
  const reduceMotion = !!useReducedMotion();
  /** A card tapped to be changed. Otherwise the next empty space is up. */
  const [changing, setChanging] = useState<Space | null>(null);
  const [openSuit, setOpenSuit] = useState<Suit | null>(null);
  const [peeking, setPeeking] = useState(false);
  /** The hand just cleared, in case "New hand" was tapped by mistake. */
  const [cleared, setCleared] = useState<HandHelperState | null>(null);

  const upNext = nextEmpty(draft);
  const target = changing ?? upNext;
  const hidden = draft.covered && !peeking;
  const started = draft.order.length > 0;

  /** Every change to the cards. The open suit closes unless there's more of the same stage to fill. */
  const change = (next: HandHelperState, keepSuitOpen = false) => {
    setChanging(null);
    if (!keepSuitOpen) setOpenSuit(null);
    onDraftChange(next);
  };

  const pick = (card: Card) => {
    if (!target) return;
    navigator.vibrate?.(8);
    const next = placeCard(draft, target, card);
    setCleared(null);
    change(next, stageOf(nextEmpty(next)) === stageOf(target));
  };

  const startNextHand = () => {
    setCleared(draft);
    change(nextHand(draft));
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      if (openSuit) setOpenSuit(null);
      else onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [openSuit, onClose]);

  // Never leave the cards showing once the finger's up, however that happens.
  useEffect(() => {
    if (!peeking) return;
    const hide = () => setPeeking(false);
    window.addEventListener("pointerup", hide);
    window.addEventListener("pointercancel", hide);
    window.addEventListener("blur", hide);
    document.addEventListener("visibilitychange", hide);
    return () => {
      window.removeEventListener("pointerup", hide);
      window.removeEventListener("pointercancel", hide);
      window.removeEventListener("blur", hide);
      document.removeEventListener("visibilitychange", hide);
    };
  }, [peeking]);

  const space = (row: Space["row"], index: number) => {
    const here: Space = { row, index };
    const card = cardAt(draft, here);
    const covered = hidden && row === "hole";
    const where = describeSpace(draft, here);
    const select = (to: Space | null) => () => {
      setChanging(to);
      setOpenSuit(null);
    };
    return (
      <CardSpace
        key={`${row}${index}`}
        card={card}
        covered={covered}
        selected={sameSpace(target, here)}
        label={!card ? `${where}, empty` : covered ? `${where}, covered. Tap to change` : `${cardName(card)}. Tap to change`}
        onClick={card ? select(sameSpace(changing, here) ? null : here) : sameSpace(upNext, here) ? select(null) : undefined}
        className={row === "board" && index >= 3 ? "ml-1" : ""}
      />
    );
  };

  const changingCard = changing && cardAt(draft, changing);
  const prompt = !target
    ? "That's the whole hand"
    : !changingCard
      ? describeSpace(draft, target)
      : hidden && target.row === "hole"
        ? "Change this card"
        : `Change the ${rankLabel(changingCard.rank)}${suitSymbol(changingCard.suit)}`;

  // On <body>: the page's own layer sits under the site's top bar (see CountUpSheet).
  return createPortal(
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
        initial={reduceMotion ? false : { y: 40, opacity: 0.8 }}
        animate={{ y: 0, opacity: 1 }}
        exit={reduceMotion ? { opacity: 0 } : { y: 40, opacity: 0 }}
        transition={{ type: "spring", damping: 28, stiffness: 320 }}
        onClick={(e) => e.stopPropagation()}
        // Look: the same dark padded rail round a felt face as the other
        // live-table sheets. The cards and the suits stay put; if a small
        // screen runs out of room, only the answer between them scrolls.
        className="relative isolate w-full md:max-w-sm max-h-[97%] flex flex-col overflow-hidden bg-[#0a0d0b] bg-[radial-gradient(ellipse_at_50%_0%,rgba(22,101,52,0.36),rgba(8,30,17,0.45)_50%,rgba(0,0,0,0.6))] border-[5px] border-b-0 md:border-b-[5px] border-[#14100c] rounded-t-[1.75rem] md:rounded-[1.75rem] shadow-[inset_0_1px_0_rgba(255,255,255,0.08),0_0_0_1px_rgba(255,255,255,0.06),0_-10px_50px_rgba(0,0,0,0.6)]"
      >
        {/* The max-[359px] bits are for a phone with its display size turned right up. */}
        <div className="shrink-0 flex items-center gap-1.5 pl-3.5 pr-1 pt-1.5">
          <h2
            id="hand-helper-title"
            className="mr-auto min-w-0 truncate text-[17px] font-black tracking-tight max-[359px]:text-[15px]"
          >
            Hand Helper
          </h2>
          <button
            type="button"
            onClick={() => change(switchVariant(draft))}
            aria-label={`Playing ${draft.variant === "omaha" ? "Omaha. Switch to Hold'em" : "Hold'em. Switch to Omaha"}`}
            className={`${PILL} shrink-0 ${PILL_OFF}`}
          >
            {draft.variant === "omaha" ? "Omaha" : "Hold'em"}
            <ArrowLeftRight size={13} aria-hidden className="text-[#39FF14]/80 max-[359px]:hidden" />
          </button>
          <button
            type="button"
            onClick={() => onDraftChange({ ...draft, covered: !draft.covered })}
            aria-pressed={draft.covered}
            className={`${PILL} shrink-0 ${draft.covered ? PILL_ON : PILL_OFF}`}
          >
            {draft.covered ? (
              <Eye size={14} aria-hidden className="max-[359px]:hidden" />
            ) : (
              <EyeOff size={14} aria-hidden className="max-[359px]:hidden" />
            )}
            {draft.covered ? "Uncover" : "Cover"}
          </button>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-white/60 transition-colors hover:bg-black/30 hover:text-white"
          >
            <X size={20} />
          </button>
        </div>

        <div className="shrink-0 mx-2.5 mt-1.5 rounded-2xl border border-white/[0.07] bg-black/40 px-3 pt-2 pb-3 shadow-[inset_0_2px_6px_rgba(0,0,0,0.6)] max-[359px]:mx-1 max-[359px]:px-1.5">
          <p className="mb-1.5 text-[13px] font-semibold text-white/65">Your cards</p>
          <div className="flex gap-[5px]">{draft.hole.map((_, i) => space("hole", i))}</div>
          <p className="mt-2.5 mb-1.5 text-[13px] font-semibold text-white/65">On the table</p>
          <div className="flex gap-[5px]">{draft.board.map((_, i) => space("board", i))}</div>
        </div>

        <div className="relative flex min-h-0 flex-1 flex-col">
          <div
            aria-hidden={hidden}
            className={`min-h-0 flex-1 overflow-y-auto overscroll-contain px-3.5 py-3 ${hidden ? "invisible" : ""}`}
          >
            <AnswerPanel
              state={draft}
              opponents={opponentsIn(draft, playersIn)}
              onOpponents={(opponents) => onDraftChange({ ...draft, opponents })}
            />
          </div>
          {draft.covered && (
            <button
              type="button"
              onPointerDown={() => setPeeking(true)}
              onKeyDown={(e) => {
                if (e.key !== " " && e.key !== "Enter") return;
                e.preventDefault();
                setPeeking(true);
              }}
              onKeyUp={() => setPeeking(false)}
              onBlur={() => setPeeking(false)}
              onContextMenu={(e) => e.preventDefault()}
              className={`absolute inset-2.5 flex flex-col items-center justify-center gap-1 rounded-2xl border border-dashed border-white/20 bg-black/40 text-white/70 select-none [touch-action:none] [-webkit-touch-callout:none] ${peeking ? "opacity-0" : ""}`}
            >
              <EyeOff size={24} aria-hidden className="text-[#39FF14]/80" />
              <b className="text-base font-black text-white">Covered</b>
              <span className="text-sm">Press and hold to peek</span>
            </button>
          )}
        </div>

        {/* `relative`: SuitPicker's cards rise from the top edge of this. */}
        <div className="relative z-10 shrink-0 border-t border-dashed border-white/10 bg-[#08120c] px-3.5 pt-1.5 pb-[calc(0.9rem+env(safe-area-inset-bottom))]">
          <div className="mb-1.5 flex min-h-11 items-center gap-1.5">
            <p className="min-w-0 flex-1 truncate text-[15px] font-bold">{prompt}</p>
            {changingCard ? (
              <>
                <DockButton onClick={() => change(draft)}>Keep it</DockButton>
                <DockButton danger onClick={() => change(removeCard(draft, target!))}>
                  Remove
                </DockButton>
              </>
            ) : started ? (
              <>
                {target && <DockButton onClick={startNextHand}>New hand</DockButton>}
                <DockButton onClick={() => change(undoLast(draft))}>
                  <Undo2 size={14} aria-hidden /> Undo
                </DockButton>
              </>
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
          </div>
          {target ? (
            <SuitPicker
              usedKeys={takenKeys(draft, target)}
              openSuit={openSuit}
              onOpenSuit={setOpenSuit}
              onPick={pick}
            />
          ) : (
            <button
              type="button"
              onClick={startNextHand}
              className="h-[60px] w-full rounded-2xl border-2 border-[#39FF14]/50 bg-[linear-gradient(180deg,rgba(57,255,20,0.18),rgba(57,255,20,0.06))] text-sm font-black uppercase tracking-widest text-[#39FF14] shadow-[inset_0_1px_0_rgba(255,255,255,0.1),0_4px_0_rgba(0,0,0,0.5)] transition-all hover:bg-[#39FF14]/20 hover:shadow-[0_0_20px_rgba(57,255,20,0.3)] active:translate-y-px"
            >
              Next hand
            </button>
          )}
        </div>
      </motion.div>
    </motion.div>,
    document.body,
  );
}
