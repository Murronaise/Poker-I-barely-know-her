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

import { useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { motion, useReducedMotion } from "framer-motion";
import { ArrowLeftRight, Eye, EyeOff, Minus, Plus, Undo2, X } from "@/components/icons";
import {
  bestHand,
  boardThreats,
  cardKey,
  describeHand,
  HandCategory,
  handParts,
  omahaTrap,
  rankLabel,
  suitSymbol,
  type Card,
  type Suit,
} from "@/lib/poker-hand";
import { chanceText, MAX_OPPONENTS, startOdds, type HandChance, type Odds, type OddsInput } from "@/lib/poker-odds";
import {
  cardName,
  CardSpace,
  DOCK,
  DockButton,
  HAND_WORDS,
  NextHandButton,
  PILL,
  PILL_OFF,
  PILL_ON,
  SHEET,
  TrapNote,
  TRAY,
} from "./cardSheet";
import PlayingCard from "@/components/PlayingCard";
import SlideRow from "./SlideRow";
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
  reorderRow,
  sameSpace,
  stageOf,
  switchVariant,
  takenKeys,
  undoLast,
  type HandHelperState,
  type Space,
} from "./handHelper";

// ---- The win chance ---------------------------------------------------------

/** 4,000 deals in all, a slice at a time so a slow phone never freezes. */
const SLICE = 400;
const SLICES = 10;

type Answer = { key: string; own: string; mine: HandCategory | null; odds: Odds };
/** The same cards always go in the same way round, so sliding them about changes nothing in the answer. */
const inOrder = (row: (Card | null)[]) => cardsIn(row).sort((a, b) => cardKey(a).localeCompare(cardKey(b)));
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
  certain,
  fresh,
  opponents,
  onOpponents,
}: {
  win: number | null;
  /** Every card's out and nobody can beat it. */
  certain: boolean;
  fresh: boolean;
  opponents: number;
  onOpponents: (n: number) => void;
}) {
  const reduceMotion = !!useReducedMotion();
  const step =
    "inline-flex h-11 w-11 items-center justify-center text-[#7DFF62] transition-colors hover:bg-white/5 active:bg-white/10 disabled:text-white/25";
  return (
    <div className="mt-3">
      <div className="flex items-center gap-2.5">
        <strong
          className={`text-[31px] font-black leading-none tracking-tight tabular-nums transition-opacity ${fresh ? "" : "opacity-50"}`}
        >
          {win === null ? "…" : chanceText(win, certain && win === 1)}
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
          className="h-full rounded-full bg-[linear-gradient(90deg,#E8C98F,#7DFF62)] shadow-[0_0_10px_rgba(57,255,20,0.45)]"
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
              <b className="font-black tabular-nums">{chanceText(chance)}</b>
            </span>
          </span>
        );
      })}
    </p>
  );
}

/**
 * The cards that make your hand. The spare ones that only fill it up to five are
 * face down until you tap them, so three eights looks like three eights.
 */
function BestCards({ made, spare, own }: { made: Card[]; spare: Card[]; own: Set<string> }) {
  const reduceMotion = !!useReducedMotion();
  const [turned, setTurned] = useState(false);
  const isMine = (card: Card) => own.has(cardKey(card));
  const draw = (card: Card, i: number, faceDown: boolean) => (
    <motion.span
      key={cardKey(card)}
      initial={reduceMotion ? false : { opacity: 0, y: 12, rotate: -5 }}
      animate={{ opacity: 1, y: 0, rotate: 0 }}
      transition={{ delay: reduceMotion ? 0 : i * 0.04, type: "spring", damping: 16, stiffness: 300 }}
      className="relative inline-flex [perspective:400px]"
    >
      <PlayingCard
        card={card}
        size="mini"
        still
        label={isMine(card) ? `${cardName(card)}, yours` : cardName(card)}
        className={isMine(card) && !faceDown ? "ring-[2.5px] ring-[#7DFF62]" : ""}
      />
      <motion.span
        aria-hidden
        initial={false}
        animate={reduceMotion ? { opacity: faceDown ? 1 : 0 } : { rotateY: faceDown ? 0 : 90 }}
        transition={{ duration: reduceMotion ? 0 : 0.16, ease: "easeOut" }}
        className="pointer-events-none absolute inset-0 card-back rounded-[8px] brightness-[0.62]"
      />
    </motion.span>
  );
  return (
    <div className="mt-2 flex items-center gap-1.5">
      {made.map((card, i) => draw(card, i, false))}
      {spare.length > 0 && (
        <button
          type="button"
          onClick={() => setTurned(!turned)}
          aria-pressed={turned}
          aria-label={`${spare.length === 1 ? "1 spare card" : `${spare.length} spare cards`}${turned ? `: ${spare.map(cardName).join(", ")}. Tap to turn face down` : ", face down. Tap to turn over"}`}
          className="flex gap-1.5 rounded-lg"
        >
          {spare.map((card, i) => draw(card, made.length + i, !turned))}
        </button>
      )}
      <span className="ml-1.5 text-[13px] leading-tight text-white/65">
        {[...made, ...(turned ? spare : [])].some(isMine) ? (
          <>
            <b className="block font-black text-[#7DFF62]">Green</b>
            is yours
          </>
        ) : (
          "Everyone has this"
        )}
      </span>
    </div>
  );
}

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
  const own = inOrder(state.hole);
  const onTable = inOrder(state.board);
  const size = HOLE_CARDS[state.variant];
  const ready = own.length === size;
  // One or two cards of the flop don't say anything yet.
  const board = onTable.length >= 3 ? onTable : [];
  const answer = useOdds(ready ? { variant: state.variant, hole: own, board, opponents } : null);

  const hand = useMemo(() => {
    const mine = inOrder(state.hole);
    const table = inOrder(state.board);
    if (mine.length < HOLE_CARDS[state.variant] || table.length < 3) return null;
    const value = bestHand(state.variant, mine, table);
    return {
      value,
      parts: handParts(value),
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

      {hand && <BestCards {...hand.parts} own={hand.own} />}

      {hand?.trap && <TrapNote trap={hand.trap} whose="your" className="mt-2.5" />}

      <WinChance
        win={answer?.odds.win ?? null}
        certain={river && !!hand?.unbeatable}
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
        <p className="mt-2.5 text-[15px] font-bold text-[#7DFF62]">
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
  /** Slid a card yet? Then you don't need telling that you can. */
  const [slid, setSlid] = useState(false);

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
        card={card}
        covered={covered}
        selected={sameSpace(target, here)}
        label={!card ? `${where}, empty` : `${covered ? `${where}, covered` : cardName(card)}. Tap to change, slide to move`}
        onClick={card ? select(sameSpace(changing, here) ? null : here) : sameSpace(upNext, here) ? select(null) : undefined}
      />
    );
  };

  const order = (row: Space["row"]) => (keys: string[]) => {
    setSlid(true);
    // Another card may be in that space now.
    if (changing) {
      setChanging(null);
      setOpenSuit(null);
    }
    onDraftChange(reorderRow(draft, row, keys));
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
        // The cards and the suits stay put; if a small screen runs out of room,
        // only the answer between them scrolls.
        className={`${SHEET} md:max-w-sm max-h-[97%]`}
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
            <ArrowLeftRight size={13} aria-hidden className="text-[#7DFF62]/80 max-[359px]:hidden" />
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

        <div className={TRAY}>
          <p className="mb-1.5 flex justify-between text-[13px] font-semibold text-white/65">
            Your cards
            {!slid && cardsIn(draft.hole).length > 1 && <span className="font-normal">Slide to reorder</span>}
          </p>
          <SlideRow row={draft.hole} label="Your cards" onOrder={order("hole")}>
            {(i) => space("hole", i)}
          </SlideRow>
          <p className="mt-2.5 mb-1.5 text-[13px] font-semibold text-white/65">On the table</p>
          <SlideRow row={draft.board} label="On the table" spaceClass={(i) => (i >= 3 ? "ml-1" : "")} onOrder={order("board")}>
            {(i) => space("board", i)}
          </SlideRow>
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
              <EyeOff size={24} aria-hidden className="text-[#7DFF62]/80" />
              <b className="text-base font-black text-white">Covered</b>
              <span className="text-sm">Press and hold to peek</span>
            </button>
          )}
        </div>

        <div className={DOCK}>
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
            <NextHandButton onClick={startNextHand} />
          )}
        </div>
      </motion.div>
    </motion.div>,
    document.body,
  );
}
