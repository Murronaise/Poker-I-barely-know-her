"use client";

// How the tournament runs. The host says how long they've got and the app works
// out the blinds; the rest is what it costs, buying back in and who gets paid.

import { symbolHere } from "@/lib/groups/settings";
import { formatMoney } from "@/lib/money";
import { levelsForNight, ordinal, prizesFor, STARTING_STACK, type TournamentState } from "@/lib/tournament";
import { Choices, HINT, Switch } from "./parts";

export type TournamentSetup = { hours: number; state: TournamentState };

export const USUAL_TOURNAMENT: TournamentSetup = {
  hours: 3,
  state: { prizePence: 2000, bountyPence: 500, startingStack: STARTING_STACK, buyBackLevels: 4, paidPlaces: 3, knockOuts: [] },
};

const MAX_POUNDS = 1000;

function Pounds({ label, pence, onPence }: { label: string; pence: number; onPence: (p: number) => void }) {
  return (
    <label className="flex min-h-14 items-center gap-1.5 rounded-[10px] border border-[#59636B] bg-black/50 px-3.5 focus-within:border-[#7DFF62]">
      <span className="flex-1 text-[17px] font-semibold text-[#C9C4B8]">{label}</span>
      <span className="text-[19px] font-bold text-[#C9C4B8]">{symbolHere()}</span>
      <input
        inputMode="numeric"
        value={pence === 0 ? "" : String(pence / 100)}
        placeholder="0"
        onChange={(e) => onPence(Math.min(MAX_POUNDS, Number(e.target.value.replace(/\D/g, "")) || 0) * 100)}
        className="w-14 bg-transparent text-right text-[19px] font-bold tabular-nums outline-none"
      />
    </label>
  );
}

export type TournamentPart = "hours" | "cost" | "back" | "extras" | "paid";

/** What each box says on its door. */
export const TOURNAMENT_BOXES: { id: TournamentPart; label: string; value: (s: TournamentSetup) => string }[] = [
  { id: "hours", label: "How long?", value: (s) => `${s.hours} hours` },
  { id: "cost", label: "To play", value: ({ state }) => `${formatMoney((state.prizePence + state.bountyPence) / 100, { short: true })} each` },
  { id: "back", label: "Buying back in", value: ({ state }) => (state.buyBackLevels ? `First ${state.buyBackLevels} levels` : "No") },
  { id: "paid", label: "Who gets paid", value: ({ state }) => (state.paidPlaces === 1 ? "Winner" : `Top ${state.paidPlaces}`) },
  { id: "extras", label: "Top-ups and antes", value: ({ state }) => (state.topUp && state.antes ? "Both" : state.topUp ? "Top-ups" : state.antes ? "Antes" : "Neither") },
];

export default function TournamentStep({ part, setup, onSetup, players }: { part: TournamentPart; setup: TournamentSetup; onSetup: (s: TournamentSetup) => void; players: number }) {
  const { hours, state } = setup;
  const change = (patch: Partial<TournamentState>) => onSetup({ ...setup, state: { ...state, ...patch } });
  const seats = Math.max(2, players);
  const minutes = levelsForNight(hours, seats, state.buyBackLevels, state.startingStack, state.topUp)[0].minutes;
  const pool = players * state.prizePence;
  const ready = state.prizePence > 0;
  switch (part) {
    case "hours":
      return (
        <>
          <Choices label="How long have you got?" value={hours} options={[[2, "2 hours"], [3, "3 hours"], [4, "4 hours"]]} onPick={(h) => onSetup({ ...setup, hours: h })} />
          <p className={HINT}>
            Blinds go up every {minutes} minutes. {state.startingStack.toLocaleString("en-GB")} chips each.
          </p>
        </>
      );
    case "cost":
      return (
        <>
          <div className="grid gap-2.5">
            <Pounds label="Prizes" pence={state.prizePence} onPence={(prizePence) => change({ prizePence })} />
            <Pounds label="Bounty" pence={state.bountyPence} onPence={(bountyPence) => change({ bountyPence })} />
          </div>
          <p className={HINT}>
            {!ready
              ? "Put something into the prizes first."
              : state.bountyPence > 0
                ? `Knock somebody out and you win their ${formatMoney(state.bountyPence / 100)} bounty.`
                : "No bounties: it all goes on the prizes."}
          </p>
        </>
      );
    case "back":
      return <Choices label="Buying back in" value={state.buyBackLevels} options={[[0, "No"], [4, "First 4 levels"], [6, "First 6"]]} onPick={(buyBackLevels) => change({ buyBackLevels })} />;
    case "extras":
      return (
        <>
          <Switch
            title="Top-ups"
            words={`Up to the end of the break, everyone can pay ${formatMoney(state.prizePence / 100)} once for another ${state.startingStack.toLocaleString("en-GB")} chips.`}
            on={state.topUp === true}
            onChange={(on) => change({ topUp: on || undefined })}
          />
          <Switch title="Antes" words="After the break, the big blind puts in the same again, so every pot's worth fighting for." on={state.antes === true} onChange={(on) => change({ antes: on || undefined })} />
        </>
      );
    case "paid":
      return (
        <>
          <Choices label="Who gets paid" value={state.paidPlaces} options={[[1, "Winner"], [2, "Top 2"], [3, "Top 3"]]} onPick={(paidPlaces) => change({ paidPlaces })} />
          {players >= 2 && ready ? (
            <>
              <p className={HINT}>Prizes so far: {formatMoney(pool / 100)}</p>
              <p className="mt-2 flex flex-wrap justify-between gap-2 text-[17px] font-bold tabular-nums">
                {prizesFor(pool, state.paidPlaces, players).map((p, i) => (
                  <span key={i}>
                    <span className="text-[#E8C98F]">{ordinal(i + 1)}</span> {formatMoney(p / 100)}
                  </span>
                ))}
              </p>
            </>
          ) : (
            <p className={HINT}>{ready ? "Pick the players to see the prizes." : "Put something into the prizes first."}</p>
          )}
        </>
      );
  }
}
