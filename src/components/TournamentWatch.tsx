"use client";

// A player's own phone on a tournament night (drawing 5 in
// docs/handoff/tournament). It only reads: the host records every knock-out.
// What somebody taps under "Got enough chips?" stays on their phone.

import { useState } from "react";
import { AnimatePresence } from "framer-motion";
import { Check } from "@/components/icons";
import ActionBar from "@/app/games/[id]/_live/ActionBar";
import HandHelperSheet, { RulesSheet } from "@/app/games/[id]/_live/HandHelperSheet";
import { createHandHelperDraft, type HandHelperState } from "@/app/games/[id]/_live/handHelper";
import TournamentWinner from "@/app/games/[id]/_live/TournamentWinner";
import PlayerAvatar from "@/components/PlayerAvatar";
import SideBets from "@/components/SideBets";
import BlindAlertSwitch from "@/components/BlindAlertSwitch";
import SoundControl from "@/components/SoundControl";
import { RowEnd, RowWords } from "@/components/vault/Row";
import SeatTable, { DealerButton, seatWords } from "@/components/vault/SeatTable";
import { clock, roundFrom, Section } from "@/components/vault/watch";
import { isOnBreak } from "@/lib/blind-schedule";
import type { LiveGameSnapshot } from "@/lib/live-game-store";
import { spectatorTimeLeft } from "@/lib/live-spectator";
import {
  anteAt,
  averageStack,
  canTopUp,
  hasToppedUp,
  bountiesWon,
  chipChoices,
  chipWords,
  cupMoney,
  entriesOf,
  finishedPlaces,
  knockOutsBy,
  levelNumber,
  listNames,
  ordinal,
  prizePool,
  prizesFor,
  stackAdvice,
  stillIn,
  tournamentResults,
  untilPaidWords,
  type TournamentState,
} from "@/lib/tournament";

const ADVICE = { good: "text-[#7DFF62]", careful: "text-[#FF9F2E]", short: "text-[#FF6F61]" } as const;

export default function TournamentWatch({
  gameId,
  snapshot,
  cup,
  now,
  myName,
}: {
  gameId: string;
  snapshot: LiveGameSnapshot;
  cup: TournamentState;
  now: number;
  myName: string | null;
}) {
  const [chips, setChips] = useState<number | null>(null);
  const [showHelper, setShowHelper] = useState(false);
  const [showRules, setShowRules] = useState(false);
  const [draft, setDraft] = useState<HandHelperState>(createHandHelperDraft);

  const names = snapshot.players.map((p) => p.name);
  const results = tournamentResults(cup, names);
  if (results) {
    return (
      <main className="flex-1 px-2 py-2 text-white md:py-6">
        <TournamentWinner results={results} faces={Object.fromEntries(snapshot.players.map((p) => [p.name, p.avatar_url]))}>
          <p className="text-center text-[15px] text-white/80">The host still has to save the night.</p>
        </TournamentWinner>
      </main>
    );
  }

  const { seconds, running } = spectatorTimeLeft(snapshot, now);
  const { smallBlind, bigBlind, blindLevel } = snapshot.blinds;
  const onBreak = isOnBreak(snapshot.schedule);
  const level = snapshot.schedule ? levelNumber(snapshot.schedule.levels, snapshot.schedule.index) : blindLevel;
  const ante = snapshot.schedule ? anteAt(cup, snapshot.schedule.levels, snapshot.schedule.index, bigBlind) : 0;
  const topUpOpen = snapshot.schedule ? canTopUp(cup, snapshot.schedule.levels, snapshot.schedule.index) : false;
  const left = stillIn(cup, names);
  const out = finishedPlaces(cup, names);
  const prizes = prizesFor(prizePool(cup, names), cup.paidPlaces, names.length);
  const average = averageStack(cup, names);

  const wanted = myName?.trim().toLowerCase();
  const me = (wanted && names.find((n) => n.trim().toLowerCase() === wanted)) || null;
  const imIn = me !== null && left.includes(me);
  const myPlace = out.find((o) => o.name === me)?.place;
  const victims = me ? cup.knockOuts.filter((k) => k.by.includes(me)).map((k) => k.player) : [];
  const won = me ? (bountiesWon(cup).get(me) ?? 0) : 0;
  const bounty = cup.bountyPence > 0;
  const advice = chips === null ? null : stackAdvice(chips, bigBlind);

  const maxTime = snapshot.timer.maxTime || 1;
  const dealer = snapshot.seating?.seats[snapshot.seating.dealerSeat];
  const others = roundFrom(snapshot.players, snapshot.seating?.seats, me ?? undefined).map((p) => {
    const place = out.find((o) => o.name === p.name)?.place;
    return { name: p.name, avatarUrl: p.avatar_url, out: !!place, tag: place ? ordinal(place) : undefined, dealer: p.name === dealer };
  });
  const text = "text-[15.5px] leading-snug text-[#C9C4B8]";

  return (
    <main
      className="mx-auto w-full max-w-[460px] flex-1 pb-10 text-white lg:grid lg:max-w-5xl lg:grid-cols-[460px_minmax(0,1fr)] lg:gap-10 lg:px-6"
    >
      <div className="[--seat-rest:264px] lg:sticky lg:top-16 lg:self-start">
        <div className="relative z-10 flex items-center gap-2 pl-4 pr-2 pt-2">
          <div className="min-w-0 flex-1">
            <h1 className="truncate text-[23px] font-bold leading-tight">{me ? "Your seat" : "Tournament night"}</h1>
            <p className="truncate text-[14px] text-[#C9C4B8]">{untilPaidWords(left.length, prizes.length)}</p>
          </div>
          <SoundControl side="bottom" className="flex h-11 w-11 items-center justify-center" />
        </div>
        <SeatTable
          others={others}
          seated={me !== null}
          tone={seconds === 0 ? "out" : onBreak ? "break" : seconds < 60 ? "low" : "ok"}
          leftPct={(seconds / maxTime) * 100}
          mine={
            me ? (
              <>
                <b className={seatWords.big}>{imIn ? "You're still in" : myPlace ? `You finished ${ordinal(myPlace)}` : "You're out"}</b>
                <span className={seatWords.note}>
                  {victims.length === 0 ? "No knock-outs yet" : `${knockOutsBy(cup, me)} knock-out${victims.length === 1 ? "" : "s"}`}
                </span>
                {me === dealer && (
                  <span className={seatWords.dealing}>
                    <DealerButton /> You deal first
                  </span>
                )}
              </>
            ) : (
              <b className={seatWords.big}>You&apos;re watching</b>
            )
          }
        >
          <span className={seatWords.note}>{onBreak ? "Break" : `Level ${level}`}</span>
          <span role="timer" className={seatWords.time}>
            {clock(seconds)}
          </span>
          <b className={seatWords.blinds}>{onBreak ? "Back soon" : `${chipWords(smallBlind)} / ${chipWords(bigBlind)}`}</b>
          {ante > 0 && <span className={seatWords.note}>Big blind adds a {chipWords(ante)} ante</span>}
          {!running && <span className={seatWords.note}>The clock&apos;s stopped</span>}
          <b className={seatWords.pot}>
            {left.length} of {names.length} still in
          </b>
        </SeatTable>
        <ActionBar
          actions={[
            { id: "helper", icon: "hand", label: "Hand helper", onClick: () => setShowHelper(true), opens: true },
            { id: "rules", icon: "rules", label: "Omaha rules", onClick: () => setShowRules(true), opens: true },
          ]}
        />
      </div>

      <div className="grid gap-7 px-4 pt-5 lg:px-0 lg:pt-4">
        {me && (
          <Section
            title={
              victims.length === 0
                ? imIn
                  ? "No knock-outs yet"
                  : "No knock-outs this time"
                : `${knockOutsBy(cup, me)} knock-out${victims.length === 1 ? "" : "s"}`
            }
          >
            <p className={text}>
              {victims.length > 0 ? (
                <>
                  You got {listNames([...new Set(victims)])}.
                  {bounty && (
                    <>
                      {" "}
                      That&apos;s <b className="text-[#E8C98F]">{cupMoney(won)}</b> in bounties.
                    </>
                  )}
                </>
              ) : !imIn ? (
                <>Better luck next time.</>
              ) : bounty ? (
                <>Knock somebody out and you win their {cupMoney(cup.bountyPence)}.</>
              ) : (
                <>Who&apos;ll be your first?</>
              )}
              {imIn && bounty && <> There&apos;s {cupMoney(cup.bountyPence)} on your head too.</>}
            </p>
          </Section>
        )}

        {imIn && topUpOpen && (
          <Section title={hasToppedUp(cup, me) ? "You've topped up" : "Want more chips?"}>
            <p className={text}>
              {hasToppedUp(cup, me)
                ? `You've had your extra ${chipWords(cup.startingStack)}. It's one each.`
                : `Up to the end of the break, you can pay ${cupMoney(cup.prizePence)} once for another ${chipWords(cup.startingStack)}. Tell the host.`}
            </p>
          </Section>
        )}

        {imIn && (
          <Section title="Got enough chips?">
            <p id="chips-got" className={text}>
              Average is {chipWords(average)}. Tap what you&apos;ve got:
            </p>
            <div role="radiogroup" aria-labelledby="chips-got" className="mt-3 grid grid-cols-3 gap-2">
              {chipChoices(average).map((n) => (
                <button
                  key={n}
                  type="button"
                  role="radio"
                  aria-checked={chips === n}
                  onClick={() => setChips(n)}
                  className={`flex min-h-12 items-center justify-center gap-1 rounded-full text-[16px] font-bold tabular-nums ${chips === n ? "text-[#7DFF62] shadow-[inset_0_0_0_2px_#7dff62]" : "shadow-[inset_0_0_0_1.5px_#59636b]"}`}
                >
                  {chips === n && <Check size={16} strokeWidth={3} aria-hidden />}
                  {chipWords(n)}
                </button>
              ))}
            </div>
            {advice && (
              <p aria-live="polite" className="mt-3 text-[16px] font-bold">
                {advice.blinds} big blind{advice.blinds === 1 ? "" : "s"}. <span className={ADVICE[advice.tone]}>{advice.words}</span>
              </p>
            )}
          </Section>
        )}

        <Section title="What's paid">
          <p className="flex flex-wrap gap-x-6 gap-y-1 text-[17px] font-bold tabular-nums">
            {prizes.map((p, i) => (
              <span key={i}>
                <span className="font-semibold text-[#E8C98F]">{ordinal(i + 1)}</span> {cupMoney(p)}
              </span>
            ))}
          </p>
        </Section>

        <div className="empty:hidden">
          <BlindAlertSwitch gameId={gameId} />
        </div>

        <Section title="Who's playing" more={`${left.length} of ${names.length} still in`}>
          <ul>
            {[...left.map((name) => ({ name, place: 0 })), ...out].map(({ name, place }) => {
              const kos = knockOutsBy(cup, name);
              const again = entriesOf(cup, name) - 1;
              const notes = [
                kos > 0 ? `${kos} knock-out${kos === 1 ? "" : "s"}` : "",
                again > 0 ? `bought back in${again > 1 ? ` ${again} times` : ""}` : "",
                hasToppedUp(cup, name) ? "topped up" : "",
              ].filter(Boolean).join(", ");
              return (
                <li key={name} className="flex min-h-[58px] items-center gap-3 border-b border-white/[0.08] py-2">
                  <PlayerAvatar name={name} avatarUrl={snapshot.players.find((p) => p.name === name)?.avatar_url} size={42} festiveHat="none" className={place ? "opacity-50" : ""} />
                  <RowWords title={name} detail={notes && notes[0].toUpperCase() + notes.slice(1)} />
                  <RowEnd tone={place ? "plain" : "go"}>{place ? `${ordinal(place)}${place <= prizes.length ? ", paid" : ""}` : "In"}</RowEnd>
                </li>
              );
            })}
          </ul>
        </Section>

        <SideBets gameId={gameId} mode="live" />
      </div>

      <AnimatePresence>
        {showHelper && <HandHelperSheet draft={draft} onDraftChange={setDraft} playersIn={left.length} onClose={() => setShowHelper(false)} />}
        {showRules && <RulesSheet key="rules" variant="omaha" onClose={() => setShowRules(false)} />}
      </AnimatePresence>
    </main>
  );
}
