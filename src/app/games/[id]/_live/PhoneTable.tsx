"use client";

// The host's table on a phone (< md). Tap somebody and the middle of the felt becomes theirs: the two things that
// happen all night, a rebuy and a bust, are right there. Everything else (food, cashing out, fixing a buy-in, other
// amounts) is under "Other".
//
// "Next" on the phone's keyboard moves to the same box for the next player still in, so doing everyone's food is quick.
// The boxes are the table's own: same handlers, same state as the tablet and desktop rows (see PlayerRosterRows.tsx).

import { useState } from "react";
import { AnimatePresence } from "framer-motion";
import { ChevronLeft } from "@/components/icons";
import LiveTable, { middle, type ClockTone, type Seat } from "@/components/vault/LiveTable";
import { ROW, RowWords } from "@/components/vault/Row";
import { CHOICE, CHOICE_OFF, FIELD, LABEL } from "@/app/games/create/_components/parts";
import { Brass } from "@/components/icons";
import { symbolHere } from "@/lib/groups/settings";
import { formatMoney } from "@/lib/money";
import ToolSheet, { DO_IT } from "./ToolSheet";
import type { DraftField, PlayerRowHandlers } from "./PlayerRosterRows";
import { nextPlaying, rowStatus } from "./rowStatus";
import { formatSessionTime, type PlayerState } from "./types";

const short = (pounds: number) => formatMoney(pounds, { short: true });

export type PhoneClock = {
  tone: ClockTone;
  leftPct: number;
  time: string;
  running: boolean;
  /** "£0.10 / £0.20" */
  blinds: string;
  next: string;
  /** "Level 2", or "Level 2, automatic". */
  level: string;
  /** The big clock, with the settings, reset and the log. */
  onOpen: () => void;
};

export default function PhoneTable({
  players,
  rebuyPresets,
  handlers,
  clock,
  sessionSeconds,
  wants,
  sent,
  onCheckCount,
  onMoney,
}: {
  players: PlayerState[];
  /** Half, usual and double (see rebuyPresetsFor). */
  rebuyPresets: number[];
  handlers: PlayerRowHandlers;
  clock: PhoneClock;
  sessionSeconds: number;
  /** Who's asked for more chips, and how much in pounds. */
  wants: Record<string, number>;
  /** Who's sent in a count of their chips, and its id. */
  sent: Record<string, string>;
  onCheckCount: (id: string) => void;
  onMoney: () => void;
}) {
  const [picked, setPicked] = useState<string | null>(null);
  const [other, setOther] = useState<{ name: string; field?: DraftField } | null>(null);
  const [half, usual, double] = rebuyPresets;
  const status = (p: PlayerState) => rowStatus(p, handlers.isEditingCashOut(p.name));
  const net = (p: PlayerState) => (p.cashOut ?? 0) - p.buyIn - p.foodSpend;

  const seats: Seat[] = players.map((p) => {
    const state = status(p);
    const out = state !== "playing";
    const tag = out
      ? `${state === "busted" ? "Bust" : "Out"} ${formatMoney(net(p), { signed: true, short: true })}`
      : wants[p.name]
        ? `Wants ${short(wants[p.name])}`
        : sent[p.name]
          ? "Count sent"
          : p.guest
            ? "Guest"
            : undefined;
    return {
      name: p.name,
      avatarUrl: p.avatar_url,
      tag,
      out,
      asks: !out && Boolean(wants[p.name] || sent[p.name]),
      words: `${tag ? `${tag}, ` : ""}in for ${short(p.buyIn)}${p.foodSpend > 0 ? `, food ${short(p.foodSpend)}` : ""}`,
    };
  });

  const inFor = players.reduce((sum, p) => sum + p.buyIn, 0);
  const stillIn = players.filter((p) => status(p) === "playing").length;
  const p = players.find((q) => q.name === picked);
  const state = p && status(p);
  const boxesFor = other && players.find((q) => q.name === other.name);

  return (
    <>
      <LiveTable
        seats={seats}
        selected={p ? p.name : null}
        onSelect={setPicked}
        leftPct={clock.leftPct}
        tone={clock.tone}
        clock={
          <button type="button" onClick={clock.onOpen} className="w-full" aria-label={`${clock.time} left, ${clock.level}, ${clock.blinds}. Open the clock and the log`}>
            <span className={middle.note}>{clock.tone === "break" ? "On a break" : clock.tone === "out" ? "Time's up" : clock.running ? "Blinds go up in" : "The clock's stopped"}</span>
            <span className={middle.time}>{clock.time}</span>
            <span className={middle.blinds}>{clock.blinds}</span>
            <span className={`${middle.note} block`}>then {clock.next}</span>
            {!p && <span className={`${middle.note} block`}>{clock.level}</span>}
          </button>
        }
      >
        {!p ? (
          <>
            <button type="button" className={middle.pot} onClick={onMoney}>
              Buy-ins {short(inFor)}
            </button>
            <p className={middle.note}>
              {stillIn} of {players.length} still in
            </p>
            <p className={middle.note}>Playing for {formatSessionTime(sessionSeconds)}</p>
          </>
        ) : (
          <>
            <p className={middle.who}>{p.name}</p>
            <p className={middle.note} aria-live="polite">
              {state === "playing" ? `in for ${short(p.buyIn)}` : `${state === "busted" ? "Bust" : `Out with ${short(p.cashOut ?? 0)}`}, ${formatMoney(net(p), { signed: true, short: true })}`}
              {p.foodSpend > 0 && `, food ${short(p.foodSpend)}`}
            </p>
            {state === "playing" ? (
              <>
                <button type="button" data-go="" className={middle.pill} onClick={() => handlers.rebuyPlayer(p.name, usual)} aria-label={`${p.name} rebuys ${short(usual)}`}>
                  Rebuy {short(usual)}
                </button>
                <div className={middle.two}>
                  <button type="button" data-out="" className={middle.pill} onClick={() => handlers.bustPlayer(p.name)} aria-label={`${p.name} is bust`}>
                    Bust
                  </button>
                  <button type="button" className={middle.pill} onClick={() => setOther({ name: p.name })} aria-haspopup="dialog">
                    Other
                  </button>
                </div>
              </>
            ) : (
              <button type="button" data-go="" className={middle.pill} onClick={() => handlers.undoBust(p.name)}>
                {state === "busted" ? "Bring back" : "Undo cash out"}
              </button>
            )}
            <button type="button" className={middle.back} onClick={() => setPicked(null)}>
              <ChevronLeft size={17} aria-hidden /> Back
            </button>
          </>
        )}
      </LiveTable>

      <AnimatePresence>
        {boxesFor && (
          <ToolSheet
            key="boxes" // the same sheet for everybody, so "Next" doesn't take the cursor out of the box
            title={boxesFor.name}
            onClose={() => setOther(null)}
            dock={
              <button type="button" onClick={() => setOther(null)} className={DO_IT}>
                Done
              </button>
            }
          >
            <PlayerBoxes
              // A fresh set when "Next" brings in the next player, so the same box takes the typing.
              key={`${boxesFor.name} ${other.field ?? ""}`}
              player={boxesFor}
              playing={status(boxesFor) === "playing"}
              amounts={[half, usual, double]}
              handlers={handlers}
              startIn={other.field}
              next={nextPlaying(players, boxesFor.name)}
              onNext={(name, field) => {
                setPicked(name);
                setOther({ name, field });
              }}
              sentId={sent[boxesFor.name]}
              onRebuy={(amount) => {
                handlers.rebuyPlayer(boxesFor.name, amount);
                setOther(null); // so Undo can be seen
              }}
              onCheckCount={(id) => {
                setOther(null);
                onCheckCount(id);
              }}
            />
          </ToolSheet>
        )}
      </AnimatePresence>
    </>
  );
}

function PlayerBoxes({
  player: p,
  playing,
  amounts,
  handlers,
  startIn,
  next,
  onNext,
  sentId,
  onRebuy,
  onCheckCount,
}: {
  player: PlayerState;
  playing: boolean;
  amounts: number[];
  handlers: PlayerRowHandlers;
  startIn?: DraftField;
  /** The next player still in, if there is one. */
  next: string | null;
  onNext: (name: string, field: DraftField) => void;
  sentId?: string;
  onRebuy: (amount: number) => void;
  onCheckCount: (id: string) => void;
}) {
  const box = (field: DraftField, label: string, value: number | null, onBlur?: (name: string) => void) => (
    <label className="min-w-0">
      <span className={LABEL}>{label}</span>
      <span className="relative block">
        <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[17px] font-bold text-[#C9C4B8]">{symbolHere()}</span>
        <input
          type="text"
          inputMode="decimal"
          pattern="[0-9]*[.,]?[0-9]*"
          autoComplete="off"
          autoFocus={startIn === field}
          enterKeyHint={next ? "next" : "done"}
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
            e.currentTarget.blur(); // finishes this player's amount first
            if (next) onNext(next, field);
          }}
          placeholder={field === "cashOut" ? "Still in" : "0"}
          className={`${FIELD} pl-7! pr-2! placeholder:text-[15px] placeholder:font-semibold placeholder:text-white/50`}
        />
      </span>
    </label>
  );

  if (!playing)
    return (
      <div className="pt-1">
        <p className="text-[17px] text-[#C9C4B8]">{p.cashOut === 0 ? "Bust." : `Out with ${short(p.cashOut ?? 0)}.`}</p>
        <button type="button" onClick={() => handlers.undoBust(p.name)} className={`${CHOICE} ${CHOICE_OFF} mt-4 w-full`}>
          {p.cashOut === 0 ? "Bring back" : "Undo cash out"}
        </button>
      </div>
    );

  return (
    <div className="pt-1">
      <div className="grid grid-cols-3 gap-2">
        {box("buyIn", "Buy-in", p.buyIn, handlers.commitBuyInChange)}
        {box("foodSpend", "Food", p.foodSpend)}
        {box("cashOut", "Cash out", p.cashOut, handlers.commitCashOutChange)}
      </div>
      {sentId && (
        <button type="button" onClick={() => onCheckCount(sentId)} className={`${ROW} mt-2`}>
          <Brass name="countsin" size={27} />
          <RowWords title="Check their count" detail={`${p.name} has counted their chips and sent it in`} />
        </button>
      )}
      <p className={`${LABEL} mt-5`}>Rebuy a different amount</p>
      <div className="grid grid-cols-3 gap-2">
        {amounts.map((amount) => (
          <button key={amount} type="button" onClick={() => onRebuy(amount)} aria-label={`${p.name} rebuys ${short(amount)}`} className={`${CHOICE} ${CHOICE_OFF}`}>
            {short(amount)}
          </button>
        ))}
      </div>
      <p className="mt-3 text-[15px] leading-snug text-[#C9C4B8]">They&apos;re in for {short(p.buyIn)} so far.</p>
    </div>
  );
}
