"use client";

// The end of a tournament: the trophy, the podium and what everyone won or lost.
// The host sees it before saving, with a way back; players see it on their phones.

import Image from "next/image";
import type { ReactNode } from "react";
import { formatMoneyPence } from "@/lib/money";
import type { TournamentResult } from "@/lib/tournament";

const signed = (pence: number) => `${pence > 0 ? "+" : pence < 0 ? "-" : ""}${formatMoneyPence(Math.abs(pence))}`;

const list = (names: string[]) => (names.length < 2 ? names.join("") : `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}`);

export default function TournamentWinner({ results, children }: { results: TournamentResult[]; children?: ReactNode }) {
  const winners = results.filter((r) => r.place === 1);
  const top = winners[0];
  const won = top.prizePence + top.bountyPence;
  const second = results.find((r) => r.place === 2);
  const third = results.find((r) => r.place === 3);
  const alone = winners.length === 1;
  return (
    <div className="relative mx-auto w-full max-w-md overflow-hidden rounded-3xl bg-black pb-4">
      <Image src="/tournament/final.webp" alt="" width={1024} height={1024} priority className="pointer-events-none absolute left-1/2 top-0 w-[36rem] max-w-none -translate-x-1/2" />
      <div className="relative px-3 pt-5 text-center [text-shadow:0_2px_10px_#000]">
        <h1 className="text-balance text-3xl font-black leading-tight tracking-tight">
          {alone ? `${top.name} wins it` : `${list(winners.map((w) => w.name))} share it`}
        </h1>
        <p className="mt-0.5 font-bold text-[#f0cd7a]">
          {alone
            ? `${formatMoneyPence(won)} in all${top.knockOuts > 0 ? `, with ${top.knockOuts} knock-out${top.knockOuts === 1 ? "" : "s"}` : ""}`
            : `${formatMoneyPence(top.prizePence)} each from the prizes`}
        </p>
      </div>
      {alone ? (
        <div className="relative mx-auto mt-2 h-[21rem] w-[21.5rem] max-w-full">
          <Image src="/tournament/trophy.webp" alt="" width={460} height={616} priority className="absolute left-1/2 top-0 z-10 h-[11.6rem] w-auto -translate-x-1/2" />
          <Image src="/tournament/podium.webp" alt="" width={616} height={292} priority className="absolute bottom-0 left-0 w-full" />
          {second && <Name className="left-0 top-[9.7rem]">{second.name}</Name>}
          {third && <Name className="right-0 top-[10.2rem]">{third.name}</Name>}
        </div>
      ) : (
        <Image src="/tournament/trophy.webp" alt="" width={460} height={616} priority className="relative mx-auto my-4 h-56 w-auto" />
      )}
      <table className="relative mx-3 mt-3 block rounded-2xl border border-white/15 bg-[#11151c]/95 px-3 py-1.5 tabular-nums">
        <thead className="block">
          <tr className="flex items-center gap-2 py-1 text-right text-[13px] text-white/60">
            <th scope="col" className="w-7 text-left font-semibold">
              <span className="sr-only">Place</span>
            </th>
            <th scope="col" className="flex-1 text-left font-semibold">
              <span className="sr-only">Player</span>
            </th>
            <th scope="col" className="w-[4.6rem] font-semibold">won</th>
            <th scope="col" className="w-[5.6rem] font-semibold">on the night</th>
          </tr>
        </thead>
        <tbody className="block">
          {results.map((r) => {
            const net = r.prizePence + r.bountyPence - r.paidPence;
            return (
              <tr key={r.name} className="flex min-h-9 items-center gap-2 border-t border-white/10 text-right">
                <td className={`w-7 text-left font-bold ${r.place <= 3 ? "text-[#f0cd7a]" : "text-white/70"}`}>{r.place}</td>
                <td className="min-w-0 flex-1 truncate text-left font-semibold">{r.name}</td>
                <td className="w-[4.6rem] text-white/85">{formatMoneyPence(r.prizePence + r.bountyPence)}</td>
                <td className={`w-[5.6rem] font-extrabold ${net > 0 ? "text-[#39FF14]" : net < 0 ? "text-red-400" : "text-white/70"}`}>{signed(net)}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
      {children && <div className="relative mt-4 px-3">{children}</div>}
    </div>
  );
}

function Name({ className, children }: { className: string; children: ReactNode }) {
  return (
    <span className={`absolute z-10 flex w-[34%] justify-center ${className}`}>
      <span className="max-w-full truncate rounded-full border border-[#e2b95c]/60 bg-black/85 px-3 py-0.5 text-[15px] font-extrabold text-[#f7dc9a]">{children}</span>
    </span>
  );
}
