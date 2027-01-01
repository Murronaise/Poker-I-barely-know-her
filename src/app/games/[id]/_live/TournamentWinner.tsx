"use client";

// The end of a tournament: the cup with the winner's name on it, and what everyone won or lost.
// The host sees it before saving, with a way back; players see it on their phones.

import type { ReactNode } from "react";
import PlayerAvatar from "@/components/PlayerAvatar";
import { ROW, RowEnd, RowWords } from "@/components/vault/Row";
import WinnersCup from "@/components/vault/WinnersCup";
import { cupMoney, listNames, ordinal, type TournamentResult } from "@/lib/tournament";

const signed = (pence: number) => `${pence > 0 ? "+" : pence < 0 ? "−" : ""}${cupMoney(Math.abs(pence))}`;

export default function TournamentWinner({
  results,
  faces,
  children,
}: {
  results: TournamentResult[];
  /** Photos, by name. */
  faces: Record<string, string | undefined>;
  children?: ReactNode;
}) {
  const winners = results.filter((r) => r.place === 1);
  const top = winners[0];
  const won = top.prizePence + top.bountyPence;
  const alone = winners.length === 1;
  return (
    <div className="mx-auto w-full max-w-[460px] px-4 pb-6">
      <div className="text-center">
        <h1 className="text-balance text-[28px] font-bold leading-tight [overflow-wrap:anywhere]">
          {alone ? `${top.name} wins it` : `${listNames(winners.map((w) => w.name))} share it`}
        </h1>
        <p className="mt-0.5 text-[17px] font-semibold text-[#E8C98F]">
          {alone
            ? `${cupMoney(won)} in all${top.knockOuts > 0 ? `, with ${top.knockOuts} knock-out${top.knockOuts === 1 ? "" : "s"}` : ""}`
            : `${cupMoney(top.prizePence)} each from the prizes`}
        </p>
      </div>
      <div className="mx-auto -mt-1 w-[min(100%,46svh)]">
        <WinnersCup winners={winners.map((w) => ({ name: w.name, avatarUrl: faces[w.name] }))} />
      </div>
      <p className="flex justify-between text-[14px] text-[#C9C4B8]">
        <span>What they won</span>
        <span>On the night</span>
      </p>
      <ol>
        {results.map((r) => {
          const net = r.prizePence + r.bountyPence - r.paidPence;
          return (
            <li key={r.name} className={ROW}>
              <PlayerAvatar name={r.name} avatarUrl={faces[r.name]} size={42} festiveHat="none" className="shrink-0 rounded-full" />
              <RowWords title={r.name} detail={`${ordinal(r.place)}, won ${cupMoney(r.prizePence + r.bountyPence)}`} />
              <RowEnd tone={net > 0 ? "go" : net < 0 ? "owe" : "plain"}>{signed(net)}</RowEnd>
            </li>
          );
        })}
      </ol>
      {children && <div className="mt-5">{children}</div>}
    </div>
  );
}
