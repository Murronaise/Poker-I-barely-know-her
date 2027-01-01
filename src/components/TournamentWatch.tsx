"use client";

// A player's own phone on a tournament night (drawing 5 in
// docs/handoff/tournament). It only reads: the host records every knock-out.
// What somebody taps under "Got enough chips?" stays on their phone.

import Image from "next/image";
import { useState } from "react";
import { AnimatePresence } from "framer-motion";
import { Spade } from "@/components/icons";
import HandHelperSheet from "@/app/games/[id]/_live/HandHelperSheet";
import { createHandHelperDraft, type HandHelperState } from "@/app/games/[id]/_live/handHelper";
import TournamentWinner from "@/app/games/[id]/_live/TournamentWinner";
import PlayerAvatar from "@/components/PlayerAvatar";
import SideBets from "@/components/SideBets";
import BlindAlertSwitch from "@/components/BlindAlertSwitch";
import SoundControl from "@/components/SoundControl";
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

const CARD = "rounded-2xl border border-white/15 bg-[#15171A]/95 p-4";
const ADVICE = { good: "text-[#7DFF62]", careful: "text-amber-300", short: "text-red-300" } as const;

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
  const [draft, setDraft] = useState<HandHelperState>(createHandHelperDraft);

  const names = snapshot.players.map((p) => p.name);
  const results = tournamentResults(cup, names);
  if (results) {
    return (
      <main className="flex-1 px-2 py-2 text-white md:py-6">
        <TournamentWinner results={results}>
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

  return (
    <main className="relative flex-1 bg-[#0a0b0f] text-white">
      <div className="relative text-center">
        {/* Only the picture is cut off at the edge: the sound box has to hang out of here. */}
        <div aria-hidden className="absolute inset-0 overflow-hidden">
          <Image src="/tournament/final.webp" alt="" width={1024} height={1024} priority className="pointer-events-none absolute left-1/2 top-[-6.5rem] w-[34rem] max-w-none -translate-x-1/2" />
          <div className="absolute inset-0 bg-[linear-gradient(rgba(0,0,0,0.45),transparent_30%,transparent_65%,#0a0b0f)]" />
        </div>
        <div className="relative mx-auto flex max-w-xl items-center justify-between gap-2 px-4 pt-3 [text-shadow:0_2px_10px_#000]">
          <h1 className="min-w-0 truncate text-base font-bold">
            {imIn ? `You're still in, ${me}` : myPlace ? `You finished ${ordinal(myPlace)}, ${me}` : "Tournament night"}
          </h1>
          <div className="flex shrink-0 items-center gap-1">
            <span className="rounded-full border border-[#B98A45]/60 bg-black/70 px-3.5 py-1 text-sm font-extrabold text-[#E8C98F]">{onBreak ? "Break" : `Level ${level}`}</span>
            <SoundControl side="bottom" className="flex h-11 w-11 items-center justify-center rounded-xl border border-white/15 bg-black/60" />
          </div>
        </div>
        <div className="relative pb-14 [text-shadow:0_2px_12px_#000]">
          <p role="timer" className={`text-[5.4rem] font-black leading-none tracking-tighter tabular-nums ${running ? "" : "text-white/70"}`}>
            {`${String(Math.floor(seconds / 60)).padStart(2, "0")}:${String(seconds % 60).padStart(2, "0")}`}
          </p>
          <p className="mt-1 text-3xl font-black tabular-nums">{onBreak ? "Back soon" : `${chipWords(smallBlind)} / ${chipWords(bigBlind)}`}</p>
          {ante > 0 && <p className="mt-0.5 text-[15px] font-bold text-[#E8C98F] tabular-nums">Big blind adds a {chipWords(ante)} ante</p>}
          {!running && <p className="mt-0.5 text-[15px] font-bold text-amber-200">The clock&apos;s stopped</p>}
        </div>
      </div>

      <div className="relative z-10 mx-auto -mt-9 grid w-full max-w-xl grid-cols-1 gap-3 px-3 pb-8">
        {me && (
          <section className="relative min-h-44 overflow-hidden rounded-2xl border border-red-400/50 bg-[linear-gradient(120deg,#151820,#3a1a22)] p-4 pr-36">
            <Image src="/tournament/wanted.webp" alt="" width={522} height={616} sizes="140px" className="pointer-events-none absolute bottom-1 right-1 h-40 w-auto" />
            <h2 className="text-xl font-black">{victims.length === 0 ? imIn ? "No knock-outs yet" : "No knock-outs this time" : `${knockOutsBy(cup, me)} knock-out${victims.length === 1 ? "" : "s"}`}</h2>
            <p className="mt-1.5 text-[15px] leading-snug text-white/85">
              {victims.length > 0 ? (
                <>
                  You got {listNames([...new Set(victims)])}.{bounty && <> That&apos;s <b className="text-[#E8C98F]">{cupMoney(won)}</b> in bounties.</>}
                </>
              ) : !imIn ? (
                <>Better luck next time.</>
              ) : bounty ? (
                <>Knock somebody out and you win their {cupMoney(cup.bountyPence)}.</>
              ) : (
                <>Who&apos;ll be your first?</>
              )}
            </p>
            {imIn && bounty && <p className="mt-3 text-[15px] font-semibold text-red-200">There&apos;s {cupMoney(cup.bountyPence)} on your head too.</p>}
          </section>
        )}

        {imIn && topUpOpen && (
          <section className={CARD}>
            <h2 className="text-lg font-black">{hasToppedUp(cup, me) ? "You've topped up" : "Want more chips?"}</h2>
            <p className="mt-1 text-[15px] leading-snug text-white/75">
              {hasToppedUp(cup, me)
                ? `You've had your extra ${chipWords(cup.startingStack)}. It's one each.`
                : `Up to the end of the break, you can pay ${cupMoney(cup.prizePence)} once for another ${chipWords(cup.startingStack)}. Tell the host.`}
            </p>
          </section>
        )}

        {imIn && (
          <section className={CARD}>
            <h2 className="text-lg font-black">Got enough chips?</h2>
            <p id="chips-got" className="text-[15px] text-white/75">
              Average is {chipWords(average)}. Tap what you&apos;ve got:
            </p>
            <div role="radiogroup" aria-labelledby="chips-got" className="mt-2.5 grid grid-cols-3 gap-2">
              {chipChoices(average).map((n) => (
                <button
                  key={n}
                  type="button"
                  role="radio"
                  aria-checked={chips === n}
                  onClick={() => setChips(n)}
                  className={`min-h-12 rounded-xl border text-base font-bold tabular-nums ${chips === n ? "border-[#E8C98F] bg-[#4a390f]" : "border-white/15 bg-black/30"}`}
                >
                  {chipWords(n)}
                </button>
              ))}
            </div>
            {advice && (
              <p aria-live="polite" className="mt-2.5 text-base font-bold">
                {advice.blinds} big blind{advice.blinds === 1 ? "" : "s"}. <span className={ADVICE[advice.tone]}>{advice.words}</span>
              </p>
            )}
          </section>
        )}

        <section className={CARD}>
          <h2 className="text-lg font-black">{untilPaidWords(left.length, prizes.length)}</h2>
          <p className="mt-1.5 flex flex-wrap justify-between gap-x-4 gap-y-1 text-base font-semibold tabular-nums">
            {prizes.map((p, i) => (
              <span key={i}>
                <span className="text-[#E8C98F]">{ordinal(i + 1)}</span> {cupMoney(p)}
              </span>
            ))}
          </p>
        </section>

        <BlindAlertSwitch gameId={gameId} />

        {imIn && (
          <button
            type="button"
            onClick={() => setShowHelper(true)}
            className="flex min-h-14 items-center justify-center gap-2 rounded-2xl border border-[#7DFF62]/60 bg-[#7DFF62]/10 text-base font-black text-[#7DFF62]"
          >
            <Spade size={18} aria-hidden /> Hand Helper
          </button>
        )}

        <section className={CARD}>
          <h2 className="text-lg font-black">
            {left.length} of {names.length} still in
          </h2>
          <ul className="mt-2 grid gap-1">
            {[...left.map((name) => ({ name, place: 0 })), ...out].map(({ name, place }) => {
              const kos = knockOutsBy(cup, name);
              const again = entriesOf(cup, name) - 1;
              const notes = [
                kos > 0 ? `${kos} knock-out${kos === 1 ? "" : "s"}` : "",
                again > 0 ? `bought back in${again > 1 ? ` ${again} times` : ""}` : "",
                hasToppedUp(cup, name) ? "topped up" : "",
              ].filter(Boolean).join(", ");
              return (
                <li key={name} className="flex min-h-12 items-center gap-3">
                  <PlayerAvatar name={name} avatarUrl={snapshot.players.find((p) => p.name === name)?.avatar_url} size={34} className={place ? "opacity-55" : ""} />
                  <span className="min-w-0 flex-1">
                    <b className={`block truncate text-base leading-tight ${place ? "text-white/65" : ""}`}>{name}</b>
                    {notes && <span className="block truncate text-[13px] text-white/70 first-letter:uppercase">{notes}</span>}
                  </span>
                  {place > 0 && <span className={`text-base font-extrabold ${place <= prizes.length ? "text-[#E8C98F]" : "text-white/65"}`}>{ordinal(place)}</span>}
                </li>
              );
            })}
          </ul>
        </section>

        <SideBets gameId={gameId} mode="live" />
      </div>

      <AnimatePresence>
        {showHelper && <HandHelperSheet draft={draft} onDraftChange={setDraft} playersIn={left.length} onClose={() => setShowHelper(false)} />}
      </AnimatePresence>
    </main>
  );
}
