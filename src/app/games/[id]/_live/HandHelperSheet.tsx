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

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type PointerEvent, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { animate, AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { Brass, ChevronLeft, Minus, Plus } from "@/components/icons";
import PlayingCard from "@/components/PlayingCard";
import { SPADE } from "@/components/vault/CardFace";
import { ROW, RowWords } from "@/components/vault/Row";
import { answerTo, QUESTIONS, RANKS as HANDS } from "@/app/how-it-works/_night/hands";
import {
  bestHand,
  boardThreats,
  cardKey,
  describeHand,
  HandCategory,
  layOut,
  omahaTrap,
  type Card,
  type Suit,
  type Variant,
} from "@/lib/poker-hand";
import { chanceText, MAX_OPPONENTS, startOdds, type HandChance, type Odds, type OddsInput } from "@/lib/poker-odds";
import { cardName, HAND_WORDS, TrapNote } from "./cardSheet";
import PickCard from "./PickCard";
import SuitPicker from "./SuitPicker";
import TableCard from "./TableCard";
import ToolSheet from "./ToolSheet";
import {
  cardAt,
  cardsIn,
  describeSpace,
  HOLE_CARDS,
  lowToHigh,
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
import { boxOf, CARD_H, CARD_W, inset, middleOf, outline, shapeFor, warp, type Quad, type Shape } from "./tableShape";
import s from "./hand-helper.module.css";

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

/** The same cards, whichever way round they sit. */
const isIn = (cards: Card[], card: Card) => cards.some((c) => cardKey(c) === cardKey(card));

/** The big number, rolling to its new value. */
function Percent({ win, certain }: { win: number; certain: boolean }) {
  const reduceMotion = !!useReducedMotion();
  const [shown, setShown] = useState(win);
  const last = useRef(0);
  useEffect(() => {
    const run = animate(last.current, win, {
      duration: reduceMotion ? 0 : 0.5,
      onUpdate: (v) => {
        last.current = v;
        setShown(v);
      },
    });
    return () => run.stop();
  }, [win, reduceMotion]);
  const [number] = chanceText(shown === win ? win : Math.min(0.99, Math.max(0.01, shown)), certain && shown === 1).split("%");
  return (
    <>
      {number}
      <small>%</small>
    </>
  );
}

// ---- Under the table --------------------------------------------------------

const capital = (words: string) => words[0].toUpperCase() + words.slice(1);

function Part({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="pt-5">
      <h3 className="pb-1 text-[19px] font-bold">{title}</h3>
      {children}
    </section>
  );
}

const BAR = { good: "bg-[#7DFF62]", bad: "bg-[#FF6F61]", plain: "bg-[#C9C4B8]" };
function Bar({ name, chance, tone, certain }: { name: string; chance: number; tone: keyof typeof BAR; certain?: boolean }) {
  return (
    <div className="grid min-h-10 grid-cols-[1fr_82px_58px] items-center gap-3 text-[15.5px] leading-tight">
      <span>{name}</span>
      <span aria-hidden className="h-2 overflow-hidden rounded-full bg-white/12">
        <span className={`block h-full rounded-full ${BAR[tone]}`} style={{ width: `${chance * 100}%` }} />
      </span>
      <b className="text-right font-bold tabular-nums">{chanceText(chance, certain)}</b>
    </div>
  );
}

const worthSaying = (chances: HandChance[], most: number) => chances.filter((c) => c.chance >= 0.01).slice(0, most);

/** What the cards add up to: yours against theirs, your best five, what beats it, and what may still come. */
function Detail({ state, answer, opponents }: { state: HandHelperState; answer: Answer & { fresh: boolean }; opponents: number }) {
  const own = inOrder(state.hole);
  const table = inOrder(state.board);
  const average = 1 / (opponents + 1);
  const { win, ahead, behind, improve } = answer.odds;
  const hand = useMemo(() => {
    const mine = inOrder(state.hole);
    const shared = inOrder(state.board);
    if (shared.length < 3) return null;
    return {
      value: bestHand(state.variant, mine, shared),
      trap: state.variant === "omaha" ? omahaTrap(mine, shared) : null,
      unbeatable: boardThreats(state.variant, mine, shared).threats.length === 0,
    };
  }, [state]);
  const river = table.length === 5;
  const five = hand ? layOut(hand.value) : [];
  const spare = own.filter((c) => !isIn(five, c));
  const threats = worthSaying(ahead, 4);
  const hopes = worthSaying(improve, 6);
  return (
    <div className={`transition-opacity ${answer.fresh ? "" : "opacity-40"}`}>
      <Part title={`Against ${opponents} other${opponents === 1 ? "" : "s"}`}>
        <Bar name="Your chance of winning" chance={win} tone="good" certain={river && !!hand?.unbeatable} />
        <Bar name="An average hand" chance={average} tone="plain" />
        <p className="pt-1 text-[15px] text-[#C9C4B8]">
          {win > average * 1.6
            ? "Yours is a lot stronger than most."
            : win > average
              ? "Yours is a bit better than most."
              : "Yours is weaker than most. Be careful."}
        </p>
      </Part>
      {hand && (
        <Part title="Your best five">
          <ul className="flex justify-center gap-2.5 pt-1.5">
            {five.map((card) => {
              const mine = isIn(own, card);
              return (
                <li key={cardKey(card)} className="grid justify-items-center gap-1.5">
                  <PlayingCard card={card} size="mini" still label={cardName(card)} className={mine ? "ring-[2.5px] ring-[#7DFF62]" : ""} />
                  <small className={`text-sm ${mine ? "text-[#7DFF62]" : "text-[#C9C4B8]"}`}>{mine ? "Yours" : "Table"}</small>
                </li>
              );
            })}
          </ul>
          <p className="pt-2.5 text-center text-[20px] font-bold leading-snug">
            {describeHand(hand.value)}
            {spare.length > 0 && (
              <small className="block text-[15.5px] font-normal text-[#C9C4B8]">
                {spare.length === own.length
                  ? "It's all on the table, so everybody has this"
                  : `Spare: ${spare.map((c) => `the ${cardName(c)}`).join(" and ")}`}
              </small>
            )}
          </p>
          {hand.trap && <TrapNote trap={hand.trap} whose="your" className="mt-3" />}
        </Part>
      )}
      {hand && answer.mine !== null && (
        <Part title="Can anybody beat it?">
          {hand.unbeatable ? (
            <p className="py-1 text-[17px] font-bold text-[#7DFF62]">Nobody can beat this{river ? "." : " right now."}</p>
          ) : threats.length > 0 ? (
            <>
              <p className="pb-1 text-[15.5px] leading-snug">
                <b>{chanceText(behind)}</b> chance somebody is already ahead of you. They could have:
              </p>
              {threats.map(({ category, chance }) => (
                <Bar
                  key={category}
                  name={capital(HAND_WORDS[category][category === answer.mine ? "better" : "plain"])}
                  chance={chance}
                  tone="bad"
                />
              ))}
            </>
          ) : (
            <p className="text-[15.5px]">Only very rare hands beat this.</p>
          )}
        </Part>
      )}
      {!river && (
        <Part title={hand ? "What you could still make" : "What you could end up with"}>
          {hopes.length > 0 ? (
            hopes.map(({ category, chance }) => (
              <Bar key={category} name={capital(HAND_WORDS[category].plain)} chance={chance} tone="good" />
            ))
          ) : (
            <p className="text-[15.5px]">Nothing better is likely to come.</p>
          )}
        </Part>
      )}
    </div>
  );
}

/** A row of little cards, with the ones that count ringed and the rest dimmed. */
function Cards({ cards, count, small }: { cards: Card[]; count?: Card[]; small?: boolean }) {
  return (
    <span className="flex gap-1.5">
      {cards.map((card) => (
        <PlayingCard
          key={cardKey(card)}
          card={card}
          size={small ? "sm" : "mini"}
          still
          dimmed={!!count && !isIn(count, card)}
          className={count && isIn(count, card) ? "ring-2 ring-[#7DFF62]" : ""}
        />
      ))}
    </span>
  );
}

export function RulesSheet({ variant, onClose }: { variant: Variant; onClose: () => void }) {
  const omaha = variant === "omaha";
  return (
    <ToolSheet title={`How ${omaha ? "Omaha" : "Hold'em"} works`} onClose={onClose}>
      <p className="text-[16px] leading-relaxed">
        {omaha
          ? "You get four cards. Five more go face up on the table: three first (the flop), then one (the turn), then one more (the river). You make the best five cards using exactly two of yours and exactly three from the table."
          : "You get two cards. Five more go face up on the table: three first (the flop), then one (the turn), then one more (the river). You make the best five cards out of all seven, and it doesn't matter how many are yours."}
      </p>
      {omaha &&
        QUESTIONS.map((q) => {
          const { yes, best } = answerTo(q);
          return (
            <section key={q.why} className="mt-4 border-t border-white/10 pt-4">
              <h3 className="text-[17px] font-bold">
                {q.ask} {yes ? "Yes" : "No"}
              </h3>
              <div className="mt-2.5 grid grid-cols-[3.25rem_1fr] items-center gap-y-2.5 text-[15px] text-[#C9C4B8]">
                <span>Yours</span>
                <Cards cards={q.own} count={best} />
                <span>Table</span>
                <Cards cards={q.table} count={best} />
              </div>
              <p className="pt-2.5 text-[15px] leading-snug text-[#C9C4B8]">{q.why}</p>
            </section>
          );
        })}
    </ToolSheet>
  );
}

function BeatsSheet({ onClose }: { onClose: () => void }) {
  return (
    <ToolSheet title="What beats what" onClose={onClose}>
      <p className="pb-2 text-[15.5px] leading-snug text-[#C9C4B8]">
        Best at the top. If two people have the same kind, the higher cards win.
      </p>
      <ol>
        {HANDS.map((hand, i) => (
          <li key={hand.name} className="flex min-h-[60px] items-center gap-2 border-t border-white/10">
            <span className="w-5 shrink-0 text-[15px] tabular-nums text-[#C9C4B8]">{i + 1}</span>
            <span className="mr-auto text-[15.5px] font-bold leading-tight">{hand.name}</span>
            <Cards cards={hand.cards} small />
          </li>
        ))}
      </ol>
    </ToolSheet>
  );
}

// ---- The table --------------------------------------------------------------

const ROUNDS = ["Flop 1", "Flop 2", "Flop 3", "Turn", "River"];

/** The empty spaces, painted on the cloth. What's in one is turned to match its slant. */
function Spaces({ state, shape, height, next }: { state: HandHelperState; shape: Shape; height: number; next: Space | null }) {
  const { k } = shape;
  const four = state.hole.length === 4;
  const draw = (row: Space["row"], index: number) => {
    if (state[row][index]) return null;
    const mine = row === "hole";
    const whole = mine ? shape.own[index] : shape.table[index];
    // Four of your own lie over one another, so their spaces are drawn narrower.
    const q = mine && four ? inset(whole, 0.66) : whole;
    const [x, y] = middleOf(q);
    const turn = (Math.atan2(q[3] - q[1] + q[5] - q[7], q[2] - q[0] + q[4] - q[6]) * 180) / Math.PI;
    const arm = (mine ? 15 : 9) * k;
    const mark = 34 * k;
    const here = sameSpace(next, { row, index });
    const up = mine ? 0 : -10;
    return (
      <g key={`${row}${index}`} className={here ? s.next : undefined}>
        <path className={s.dip} d={outline(q)} />
        <path className={s.lip} d={outline(inset(q, 0.985))} />
        <path className={s.line} d={outline(inset(q, 0.88), 0.08)} />
        <g transform={`translate(${x} ${y}) rotate(${turn.toFixed(2)})`}>
          {here ? (
            <>
              <path className={s.plus} d={`M${-arm} ${up}h${2 * arm}M0 ${up - arm}v${2 * arm}`} />
              {!mine && <text y={up + arm + 17}>{ROUNDS[index]}</text>}
            </>
          ) : mine ? (
            <path className={s.mark} transform={`translate(${-mark / 2} ${-mark / 2}) scale(${mark / 100})`} d={SPADE} />
          ) : (
            <text y={5.5}>{ROUNDS[index]}</text>
          )}
        </g>
      </g>
    );
  };
  return (
    <svg aria-hidden className={s.spaces} width={390} height={height}>
      {state.board.map((_, i) => draw("board", i))}
      {state.hole.map((_, i) => draw("hole", i))}
    </svg>
  );
}

/** Any further than this is a slide, not a tap. */
const SLID = 6;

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
  const panel = useRef<HTMLDivElement>(null);
  const [screen, setScreen] = useState({ width: 390, height: 845 });
  /** The space being filled or changed on the sheet of cards. */
  const [picking, setPicking] = useState<{ space: Space; suit: Suit | null } | null>(null);
  const [reading, setReading] = useState<"rules" | "ranks" | null>(null);
  /** Finger down on covered cards. */
  const [peeking, setPeeking] = useState(false);
  const pressed = useRef(0);
  /** The hand just cleared, in case "New hand" was tapped by mistake. */
  const [cleared, setCleared] = useState<HandHelperState | null>(null);
  /** Spare cards you've turned back up to look at. */
  const [turned, setTurned] = useState<string[]>([]);
  const [slide, setSlide] = useState<{ key: string; dx: number } | null>(null);
  const finger = useRef<{ key: string; x: number; slid: boolean } | null>(null);
  /** Cards already on the table when this opened don't get dealt again. */
  const [dealtBefore] = useState(() => new Set(cardsIn([...draft.hole, ...draft.board]).map(cardKey)));

  useLayoutEffect(() => {
    const el = panel.current;
    if (!el) return;
    const measure = () => setScreen({ width: el.clientWidth, height: el.clientHeight });
    measure();
    const watch = new ResizeObserver(measure);
    watch.observe(el);
    return () => watch.disconnect();
  }, []);
  const scale = screen.width / 390;
  const height = Math.max(600, screen.height / scale);
  const size = HOLE_CARDS[draft.variant];
  const shape = useMemo(() => shapeFor(height, size), [height, size]);
  const { k, x, y } = shape;
  const short = k < 0.9;

  const next = nextEmpty(draft);
  const hidden = draft.covered && !peeking;
  const started = draft.order.length > 0;
  const opponents = opponentsIn(draft, playersIn);
  const own = inOrder(draft.hole);
  const onTable = inOrder(draft.board);
  const ready = own.length === size;
  // One or two cards of the flop don't say anything yet.
  const answer = useOdds(ready ? { variant: draft.variant, hole: own, board: onTable.length >= 3 ? onTable : [], opponents } : null);
  const value = useMemo(() => {
    const mine = inOrder(draft.hole);
    const table = inOrder(draft.board);
    return mine.length === HOLE_CARDS[draft.variant] && table.length >= 3 ? bestHand(draft.variant, mine, table) : null;
  }, [draft]);
  const win = answer?.odds.win ?? null;
  const certain = onTable.length === 5 && win === 1 && !!value && boardThreats(draft.variant, own, onTable).threats.length === 0;
  /** A card of yours that isn't in your best five is turned down, until you tap it. */
  const isSpare = (card: Card) => !!value && !isIn(value.cards, card) && !turned.includes(cardKey(card));

  /** Every change to the cards. */
  const change = (to: HandHelperState) => {
    setPicking(null);
    setTurned([]);
    onDraftChange(to);
  };
  const pick = (space: Space) => (card: Card) => {
    navigator.vibrate?.(8);
    setCleared(null);
    const after = placeCard(draft, space, card);
    const more = nextEmpty(after);
    const sameStage = !cardAt(draft, space) && stageOf(more) === stageOf(space);
    setTurned([]);
    setPicking(picking && more && sameStage ? { space: more, suit: null } : null);
    onDraftChange(after);
  };
  const startNextHand = () => {
    setCleared(draft);
    change(nextHand(draft));
    panel.current?.scrollTo({ top: 0, behavior: reduceMotion ? "auto" : "smooth" });
  };
  const bringBack = () => {
    if (!cleared) return;
    setCleared(null);
    change({ ...cleared, covered: draft.covered });
  };

  // A new card lands first, then everything slides into order.
  const busy = picking !== null && cardAt(draft, picking.space) !== null;
  useEffect(() => {
    if (busy || slide) return;
    const sorted = lowToHigh(draft);
    if (sorted === draft) return;
    const timer = window.setTimeout(() => onDraftChange(sorted), reduceMotion ? 0 : 620);
    return () => window.clearTimeout(timer);
  }, [draft, busy, slide, reduceMotion, onDraftChange]);

  const closeSheet = useCallback(() => setPicking(null), []);
  const closeReading = useCallback(() => setReading(null), []);
  const sheetOpen = picking !== null || reading !== null;
  useEffect(() => {
    if (sheetOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [sheetOpen, onClose]);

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

  /** Hold to look and they turn back when you let go. Tap to leave them that way. */
  const cover = {
    onPointerDown: (e: PointerEvent) => {
      if (e.button) return;
      pressed.current = e.timeStamp;
      if (draft.covered) setPeeking(true);
    },
    onContextMenu: (e: React.MouseEvent) => e.preventDefault(),
    onClick: (e: React.MouseEvent) => {
      const held = e.detail > 0 && e.timeStamp - pressed.current > 250;
      if (!(draft.covered && held)) change({ ...draft, covered: !draft.covered });
    },
  };

  const tapOwn = (index: number, card: Card) => {
    if (finger.current?.slid) return;
    if (isSpare(card)) setTurned([...turned, cardKey(card)]);
    else setPicking({ space: { row: "hole", index }, suit: null });
  };
  const moveOwn = (from: number, to: number) => {
    const keys = cardsIn(draft.hole).map(cardKey);
    if (to < 0 || to >= keys.length || from === to) return;
    keys.splice(to, 0, ...keys.splice(from, 1));
    onDraftChange({ ...reorderRow(draft, "hole", keys), arranged: true });
  };
  const sliding = (index: number, card: Card) => ({
    onPointerDown: (e: PointerEvent<HTMLButtonElement>) => {
      if (e.button) return;
      finger.current = { key: cardKey(card), x: e.clientX, slid: false };
      e.currentTarget.setPointerCapture(e.pointerId);
    },
    onPointerMove: (e: PointerEvent) => {
      const f = finger.current;
      if (f?.key !== cardKey(card) || !e.buttons) return;
      const dx = (e.clientX - f.x) / scale;
      if (!f.slid && Math.abs(dx) < SLID) return;
      f.slid = true;
      setSlide({ key: f.key, dx });
    },
    onPointerUp: () => {
      if (!slide || slide.key !== cardKey(card)) return;
      const apart = boxOf(shape.own[1]).left - boxOf(shape.own[0]).left;
      const at = cardsIn(draft.hole.slice(0, index)).length;
      setSlide(null);
      moveOwn(at, Math.min(own.length - 1, Math.max(0, at + Math.round(slide.dx / apart))));
    },
    onPointerCancel: () => setSlide(null),
    onKeyDown: (e: React.KeyboardEvent) => {
      const way = { ArrowLeft: -1, ArrowRight: 1 }[e.key];
      if (!way) return;
      e.preventDefault();
      const at = cardsIn(draft.hole.slice(0, index)).length;
      moveOwn(at, at + way);
    },
  });

  const cards = (["board", "hole"] as const).flatMap((row) =>
    draft[row].flatMap((card, index) => (card ? [{ card, row, index, key: cardKey(card) }] : [])),
  );
  const place = (row: Space["row"], index: number, card: Card): Quad => {
    const q = row === "hole" ? shape.own[index] : shape.table[index];
    // The ones in your best five stand a little forward.
    const lift = row === "hole" && value && !hidden && isIn(value.cards, card) ? (size > 2 ? 7 : 1) * k : 0;
    return q.map((v, i) => (i % 2 ? v - lift : v));
  };

  const spareDown = value ? cardsIn(draft.hole).filter(isSpare).length : 0;
  const notInIt = value ? own.filter((c) => !isIn(value.cards, c)).length : 0;
  const howTo = "Hold a suit and slide up, or tap it";
  const [headline, detail] = hidden
    ? ["Your cards are hidden", "Hold to look, tap to show"]
    : !ready
      ? [own.length ? `${size - own.length} more of your own` : `Put your ${size === 4 ? "four" : "two"} cards in`, howTo]
      : !value
        ? [onTable.length ? `${3 - onTable.length} more for the flop` : "Now the flop, three cards", howTo]
        : [
            describeHand(value),
            spareDown === 0
              ? notInIt === 0
                ? "Every card of yours is in it"
                : `Your other ${notInIt > 1 ? `${notInIt} cards aren't` : "card isn't"} in it`
              : `Your ${spareDown > 1 ? `${spareDown} spare cards are` : "spare card is"} turned down. Tap to look.`,
          ];
  const against = `${ready && !hidden ? "to win against" : "Against"} ${opponents} other${opponents === 1 ? "" : "s"}`;
  const target = picking?.space ?? next;
  const pickingCard = picking && cardAt(draft, picking.space);
  const restOfStage = picking
    ? picking.space.row === "hole"
      ? draft.hole
      : picking.space.index < 3
        ? draft.board.slice(0, 3)
        : null
    : null;

  // On <body>: the page's own layer sits under the site's top bar (see CountUpSheet).
  // Its own sheets sit beside it, not inside, so a tap on one isn't a tap on this.
  return (
    <>
      {createPortal(
        <motion.div
          role="dialog"
          aria-modal="true"
          aria-labelledby="hand-helper-title"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 z-[100] flex justify-center bg-black md:items-center"
          onClick={onClose}
        >
          <div
            ref={panel}
            onClick={(e) => e.stopPropagation()}
            className="relative h-full w-full max-w-[460px] overflow-x-hidden overflow-y-auto overscroll-contain bg-[#070909] text-white [scrollbar-width:none] md:max-h-[920px] md:rounded-[20px] md:shadow-[0_0_0_1px_#59636b]"
          >
            <div className="relative overflow-clip" style={{ height: (y(700) + (short ? 82 : 92)) * scale }}>
              <div className={`${s.stage} ${short ? s.short : ""}`} style={{ height, transform: `scale(${scale})` }}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src="/vault/cards/table.webp"
                  alt=""
                  draggable={false}
                  className={s.photo}
                  style={{ left: x(-65), top: y(0), width: 520 * k, height: 845 * k }}
                />
                <div className={s.fade} style={{ top: y(648) }} />
                <svg aria-hidden className={s.ring} width={390} height={height}>
                  {win !== null &&
                    !hidden &&
                    [9, 4.5, 2].map((wide) => (
                      <path key={wide} d={shape.edge} pathLength={100} strokeWidth={wide * k} style={{ strokeDashoffset: 100 - win * 100 }} />
                    ))}
                </svg>

                <div className={s.top}>
                  <button type="button" onClick={onClose} aria-label="Close" className="grid h-14 w-[46px] place-items-center">
                    <ChevronLeft size={26} />
                  </button>
                  <h2 id="hand-helper-title" className="mr-auto text-[26px] font-bold">
                    Hand helper
                  </h2>
                  <button
                    type="button"
                    onClick={() => change(switchVariant(draft))}
                    aria-label={`Playing ${draft.variant === "omaha" ? "Omaha. Switch to Hold'em" : "Hold'em. Switch to Omaha"}`}
                    className="flex h-14 items-center gap-1.5 pl-2 pr-3.5 text-[16px] font-semibold"
                  >
                    <Brass name={draft.variant} size={32} />
                    {draft.variant === "omaha" ? "Omaha" : "Hold'em"}
                  </button>
                </div>

                <div className={s.chance} style={{ top: y(78) }} data-busy={ready && !answer?.fresh} role="status">
                  {hidden ? (
                    <p className={s.words}>Your chance is hidden</p>
                  ) : win === null ? (
                    <p className={s.words}>Your chance</p>
                  ) : (
                    <Percent win={win} certain={certain} />
                  )}
                </div>
                <div className={s.against} role="group" aria-label="Other players in the hand" style={{ top: y(148) - 2 }}>
                  <button
                    type="button"
                    aria-label="One fewer"
                    disabled={opponents <= 1}
                    onClick={() => onDraftChange({ ...draft, opponents: opponents - 1 })}
                  >
                    <Minus size={20} strokeWidth={2.5} aria-hidden />
                  </button>
                  <span>{against}</span>
                  <button
                    type="button"
                    aria-label="One more"
                    disabled={opponents >= MAX_OPPONENTS}
                    onClick={() => onDraftChange({ ...draft, opponents: opponents + 1 })}
                  >
                    <Plus size={20} strokeWidth={2.5} aria-hidden />
                  </button>
                </div>

                <div aria-hidden className={s.pack} style={{ transform: warp(shape.pack, CARD_W, CARD_H) }}>
                  <span className={`card-back ${s.back}`} />
                </div>
                <Spaces state={draft} shape={shape} height={height} next={hidden ? null : next} />
                <AnimatePresence>
                  {cards.map(({ card, row, index, key }) => (
                    <TableCard
                      key={key}
                      card={card}
                      to={place(row, index, card)}
                      pack={shape.pack}
                      down={row === "hole" && (hidden || (isSpare(card) && !peeking))}
                      lit={!!value && !hidden && isIn(value.cards, card)}
                      faded={row === "board" && !!value && !hidden && !isIn(value.cards, card)}
                      depth={(row === "hole" ? 20 : 10) + index}
                      delay={dealtBefore.has(key) ? -1 : 0}
                      k={k}
                      slide={slide?.key === key ? slide.dx : null}
                      still={reduceMotion}
                    />
                  ))}
                </AnimatePresence>

                {draft.board.map((card, index) => {
                  const here: Space = { row: "board", index };
                  return (
                    <button
                      key={index}
                      type="button"
                      className={s.hit}
                      style={boxOf(shape.table[index])}
                      disabled={!card && !sameSpace(next, here)}
                      aria-label={card ? `${cardName(card)}. Tap to change` : `${describeSpace(draft, here)}, empty`}
                      onClick={() => setPicking({ space: here, suit: null })}
                    />
                  );
                })}
                {hidden || (draft.covered && peeking) ? (
                  <button
                    type="button"
                    {...cover}
                    className={s.cover}
                    style={{ top: y(345), height: 170 * k }}
                    aria-label="Your cards are hidden. Tap to show them, or hold to look"
                  />
                ) : (
                  draft.hole.map((card, index) => {
                    const here: Space = { row: "hole", index };
                    const box = boxOf(shape.own[index]);
                    // Only the part that isn't under the next card.
                    const width = index < size - 1 ? boxOf(shape.own[index + 1]).left - box.left : box.width;
                    return (
                      <button
                        key={card ? cardKey(card) : index}
                        type="button"
                        className={`${s.hit} ${s.own}`}
                        style={{ ...box, width }}
                        disabled={!card && !sameSpace(next, here)}
                        aria-label={
                          card
                            ? `${describeSpace(draft, here)}, ${cardName(card)}. ${isSpare(card) ? "Spare, so it's turned down. Tap to look" : "Tap to change, slide to move"}`
                            : `${describeSpace(draft, here)}, empty`
                        }
                        {...(card ? sliding(index, card) : {})}
                        onClick={() => (card ? tapOwn(index, card) : setPicking({ space: here, suit: null }))}
                      />
                    );
                  })
                )}

                <div className={s.got} style={{ top: y(535) }} role="status">
                  <b>{headline}</b>
                  <span>{detail}</span>
                </div>
                {!hidden && !draft.covered && target && (
                  <div className={s.suits} style={{ top: y(568) }}>
                    <SuitPicker
                      usedKeys={takenKeys(draft, next)}
                      openSuit={null}
                      onOpenSuit={(suit) => next && setPicking({ space: next, suit })}
                      onPick={(card) => next && pick(next)(card)}
                      pile={short ? "h-11" : "h-[50px]"}
                    />
                  </div>
                )}

                <div className={s.tools} style={{ top: y(700) + (short ? 14 : 20) }}>
                  <button type="button" {...cover} className={s.own} aria-pressed={draft.covered}>
                    <Brass name={draft.covered ? "eye" : "eyeoff"} size={34} />
                    {draft.covered ? "Show" : "Hide"}
                  </button>
                  <button
                    type="button"
                    disabled={own.length < 2}
                    onClick={() => onDraftChange(lowToHigh({ ...draft, arranged: false }))}
                  >
                    <Brass name="lowhigh" size={34} />
                    Low to high
                  </button>
                  <button
                    type="button"
                    disabled={!started && !cleared}
                    onClick={() => (started ? change(undoLast(draft)) : bringBack())}
                  >
                    <Brass name="undo" size={34} />
                    Undo
                  </button>
                  <button type="button" disabled={!started} onClick={startNextHand}>
                    <Brass name="newhand" size={34} />
                    New hand
                  </button>
                </div>
              </div>
            </div>

            <div className="px-5 pb-[calc(1.5rem+env(safe-area-inset-bottom))]">
              {hidden ? (
                <p className="py-2 text-[15px] text-[#C9C4B8]">The rest is hidden too. Tap Show to bring it back.</p>
              ) : (
                answer && <Detail state={draft} answer={answer} opponents={opponents} />
              )}
              <div className="pt-3">
                {cleared && (
                  <button type="button" onClick={bringBack} className={`${ROW} min-h-[58px]!`}>
                    <Brass name="undo" size={27} />
                    <RowWords title="Bring back the last hand" />
                  </button>
                )}
                <button type="button" onClick={() => setReading("rules")} className={`${ROW} min-h-[58px]!`}>
                  <Brass name="rules" size={27} />
                  <RowWords title={`How ${draft.variant === "omaha" ? "Omaha" : "Hold'em"} works`} />
                </button>
                <button type="button" onClick={() => setReading("ranks")} className={`${ROW} min-h-[58px]!`}>
                  <Brass name="crown" size={27} />
                  <RowWords title="What beats what" />
                </button>
              </div>
              <p className="pt-4 text-[15px] text-[#C9C4B8]">Only you see your cards, and nothing is saved.</p>
            </div>
          </div>
        </motion.div>,
        document.body,
      )}
      <PickCard
        key={picking ? `${picking.space.row}${picking.space.index}` : "shut"}
        open={picking !== null}
        title={picking ? (pickingCard ? "Change this card" : describeSpace(draft, picking.space)) : ""}
        soFar={pickingCard ? null : restOfStage}
        used={takenKeys(draft, picking?.space ?? null)}
        startSuit={picking?.suit ?? null}
        onPick={(card) => picking && pick(picking.space)(card)}
        onRemove={pickingCard && picking ? () => change(removeCard(draft, picking.space)) : null}
        onClose={closeSheet}
      />
      <AnimatePresence>
        {reading === "rules" && <RulesSheet key="rules" variant={draft.variant} onClose={closeReading} />}
        {reading === "ranks" && <BeatsSheet key="ranks" onClose={closeReading} />}
      </AnimatePresence>
    </>
  );
}
