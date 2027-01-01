"use client";

// How the tournament runs. The host says how long they've got and the app works
// out the blinds; the rest is what it costs, buying back in and who gets paid.

import { symbolHere } from "@/lib/groups/settings";
import type { ReactNode } from "react";
import { Trophy } from "@/components/icons";
import { formatMoney } from "@/lib/money";
import { levelsForNight, ordinal, prizesFor, STARTING_STACK, type TournamentState } from "@/lib/tournament";
import SetupStep from "./SetupStep";

export type TournamentSetup = { hours: number; state: TournamentState };

export const USUAL_TOURNAMENT: TournamentSetup = {
  hours: 3,
  state: { prizePence: 2000, bountyPence: 500, startingStack: STARTING_STACK, buyBackLevels: 4, paidPlaces: 3, knockOuts: [] },
};

const MAX_POUNDS = 1000;

function Choices<T extends number>({ label, value, options, onPick }: { label: string; value: T; options: readonly (readonly [T, string])[]; onPick: (v: T) => void }) {
  return (
    <div role="radiogroup" aria-label={label} className="mt-2 grid grid-cols-3 gap-2">
      {options.map(([v, words]) => (
        <button
          key={v}
          type="button"
          role="radio"
          aria-checked={value === v}
          onClick={() => onPick(v)}
          className={`min-h-11 rounded-xl border px-1 text-sm font-bold transition-colors ${
            value === v ? "border-[#B98A45] bg-[#B98A45]/15 text-[#E8C98F]" : "border-white/15 bg-white/5 text-white/85 hover:border-white/35"
          }`}
        >
          {words}
        </button>
      ))}
    </div>
  );
}

function Block({ title, right, children }: { title: string; right?: ReactNode; children: ReactNode }) {
  return (
    <div className="rounded-xl border border-white/10 bg-black/20 p-3">
      <div className="flex items-baseline justify-between gap-3">
        <h3 className="text-base font-bold">{title}</h3>
        {right}
      </div>
      {children}
    </div>
  );
}

function Switch({ title, words, on, onChange }: { title: string; words: string; on: boolean; onChange: (on: boolean) => void }) {
  return (
    <button type="button" role="switch" aria-checked={on} onClick={() => onChange(!on)} className="flex min-h-14 w-full items-center justify-between gap-3 rounded-xl border border-white/10 bg-black/20 p-3 text-left">
      <span>
        <b className="block text-base">{title}</b>
        <span className="mt-0.5 block text-sm leading-snug text-white/65">{words}</span>
      </span>
      <span aria-hidden className={`relative h-7 w-12 shrink-0 rounded-full border transition-colors ${on ? "border-[#B98A45] bg-[#B98A45]/35" : "border-white/15 bg-white/10"}`}>
        <span className={`absolute top-0.5 h-5.5 w-5.5 rounded-full transition-all ${on ? "left-[1.35rem] bg-[#E8C98F]" : "left-0.5 bg-white/50"}`} />
      </span>
    </button>
  );
}

function Pounds({ label, pence, onPence }: { label: string; pence: number; onPence: (p: number) => void }) {
  return (
    <label className="flex min-h-12 items-center gap-1.5 rounded-xl border border-white/15 bg-white/5 px-3 focus-within:border-[#B98A45]">
      <span className="flex-1 text-sm font-bold text-white/75">{label}</span>
      <span className="text-base font-black text-white/60">{symbolHere()}</span>
      <input
        inputMode="numeric"
        value={pence === 0 ? "" : String(pence / 100)}
        placeholder="0"
        onChange={(e) => onPence(Math.min(MAX_POUNDS, Number(e.target.value.replace(/\D/g, "")) || 0) * 100)}
        className="w-11 bg-transparent text-right text-base font-black tabular-nums outline-none"
      />
    </label>
  );
}

export default function TournamentStep({ setup, onSetup, players }: { setup: TournamentSetup; onSetup: (s: TournamentSetup) => void; players: number }) {
  const { hours, state } = setup;
  const change = (patch: Partial<TournamentState>) => onSetup({ ...setup, state: { ...state, ...patch } });
  const seats = Math.max(2, players);
  const minutes = levelsForNight(hours, seats, state.buyBackLevels, state.startingStack, state.topUp)[0].minutes;
  const pool = players * state.prizePence;
  const ready = state.prizePence > 0;
  return (
    <SetupStep step={3} title="Tournament" icon={Trophy} accent="yellow" ready={ready} bodyClassName="grid gap-3 p-3">
      <Block title="How long have you got?">
        <Choices label="How long have you got?" value={hours} options={[[2, "2 hours"], [3, "3 hours"], [4, "4 hours"]]} onPick={(h) => onSetup({ ...setup, hours: h })} />
        <p className="mt-2 text-sm text-white/65">
          Blinds go up every {minutes} minutes. {state.startingStack.toLocaleString("en-GB")} chips each.
        </p>
      </Block>
      <Block title="To play" right={<span className="font-black tabular-nums text-[#E8C98F]">{formatMoney((state.prizePence + state.bountyPence) / 100)} each</span>}>
        <div className="mt-2 grid grid-cols-2 gap-2">
          <Pounds label="Prizes" pence={state.prizePence} onPence={(prizePence) => change({ prizePence })} />
          <Pounds label="Bounty" pence={state.bountyPence} onPence={(bountyPence) => change({ bountyPence })} />
        </div>
        <p className="mt-2 text-sm text-white/65">
          {!ready
            ? "Put something into the prizes first."
            : state.bountyPence > 0
              ? `Knock somebody out and you win their ${formatMoney(state.bountyPence / 100)} bounty.`
              : "No bounties: it all goes on the prizes."}
        </p>
      </Block>
      <Block title="Buying back in">
        <Choices label="Buying back in" value={state.buyBackLevels} options={[[0, "No"], [4, "First 4 levels"], [6, "First 6"]]} onPick={(buyBackLevels) => change({ buyBackLevels })} />
      </Block>
      <Switch
        title="Top-ups"
        words={`Up to the end of the break, everyone can pay ${formatMoney(state.prizePence / 100)} once for another ${state.startingStack.toLocaleString("en-GB")} chips.`}
        on={state.topUp === true}
        onChange={(on) => change({ topUp: on || undefined })}
      />
      <Switch title="Antes" words="After the break, the big blind puts in the same again, so every pot's worth fighting for." on={state.antes === true} onChange={(on) => change({ antes: on || undefined })} />
      <Block title="Who gets paid" right={players >= 2 && ready ? <span className="text-sm tabular-nums text-white/65">Prizes so far: {formatMoney(pool / 100)}</span> : undefined}>
        <Choices label="Who gets paid" value={state.paidPlaces} options={[[1, "Winner"], [2, "Top 2"], [3, "Top 3"]]} onPick={(paidPlaces) => change({ paidPlaces })} />
        {players >= 2 && ready ? (
          <p className="mt-2.5 flex justify-between gap-2 text-base font-bold tabular-nums">
            {prizesFor(pool, state.paidPlaces, players).map((p, i) => (
              <span key={i}>
                <span className="text-[#E8C98F]">{ordinal(i + 1)}</span> {formatMoney(p / 100)}
              </span>
            ))}
          </p>
        ) : (
          <p className="mt-2 text-sm text-white/65">Pick the players to see the prizes.</p>
        )}
      </Block>
    </SetupStep>
  );
}
