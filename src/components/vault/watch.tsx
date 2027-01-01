// What the two watch pages (an ordinary night and a tournament) share.

import type { ReactNode } from "react";

export const clock = (seconds: number) =>
  `${String(Math.floor(seconds / 60)).padStart(2, "0")}:${String(seconds % 60).padStart(2, "0")}`;

/** Everybody else, clockwise from your left: by the seat draw if there's been one, or as the host has them. */
export function roundFrom<T extends { name: string }>(players: T[], drawn: string[] | undefined, me: string | undefined): T[] {
  const order = drawn ? [...drawn.flatMap((name) => players.find((p) => p.name === name) ?? []), ...players.filter((p) => !drawn.includes(p.name))] : players;
  const mine = order.findIndex((p) => p.name === me);
  return mine < 0 ? order : [...order.slice(mine + 1), ...order.slice(0, mine)];
}

/** A heading and what's under it. */
export function Section({ title, more, children }: { title: string; more?: string; children: ReactNode }) {
  return (
    <section>
      <div className="flex items-baseline justify-between gap-3 pb-1">
        <h2 className="text-[19px] font-bold">{title}</h2>
        {more && <span className="text-[15px] tabular-nums text-[#C9C4B8]">{more}</span>}
      </div>
      {children}
    </section>
  );
}
