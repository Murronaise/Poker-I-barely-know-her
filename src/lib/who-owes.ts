// Who owes the host, across every night that isn't settled. Pure, for /admin/owed.

import type { LedgerEntry } from "./ledger";
import { canonicalisePlayerName, type AliasMap } from "./player-aliases";

export type OwedNight = {
  gameId: string;
  /** The name on that night, which is what a tick is saved under. A merged player can have two. */
  playedAs: string;
  date: string;
  /** Signed: minus means they owe the host, plus is money due back to them. */
  pence: number;
  /** Nobody else has anything open on this night, so ticking it settles the lot. */
  lastOne: boolean;
};

export type Debtor = {
  name: string;
  /** What they owe altogether, as a plain amount. */
  owesPence: number;
  /** Already taken off: money due to them from nights they won. */
  dueBackPence: number;
  /** Oldest first. */
  nights: OwedNight[];
};

/** Everyone who owes the host once their nights are added up, the biggest debt first. */
export function whoOwes(ledger: ReadonlyMap<string, LedgerEntry>, aliases: AliasMap): { debtors: Debtor[]; youOwePence: number } {
  const openPerGame = new Map<string, number>();
  ledger.forEach((e) => e.unsettled.forEach((n) => openPerGame.set(n.gameId, (openPerGame.get(n.gameId) ?? 0) + 1)));
  // Two names that are one person are one debt.
  const people = new Map<string, Debtor>();
  ledger.forEach((e) => {
    const name = canonicalisePlayerName(e.displayName, aliases);
    const key = name.toLowerCase();
    const person = people.get(key) ?? { name, owesPence: 0, dueBackPence: 0, nights: [] };
    person.owesPence -= e.outstandingPence;
    person.nights = [
      ...person.nights,
      ...e.unsettled.map((n) => ({ gameId: n.gameId, playedAs: e.displayName, date: n.date, pence: n.pence, lastOne: openPerGame.get(n.gameId) === 1 })),
    ];
    person.dueBackPence = person.nights.reduce((sum, n) => sum + Math.max(0, n.pence), 0);
    people.set(key, person);
  });
  const all = [...people.values()];
  return {
    debtors: all.filter((p) => p.owesPence > 0).sort((a, b) => b.owesPence - a.owesPence || a.name.localeCompare(b.name)),
    youOwePence: all.reduce((sum, p) => sum + Math.max(0, -p.owesPence), 0),
  };
}

/** The WhatsApp message to one player. `to` when the money goes to somebody other than whoever's sending it. */
export function owedMessage(d: Pick<Debtor, "name" | "nights">, amount: string, payUrl: string, to?: string | null): string {
  const what = d.nights.length === 1 ? `poker on ${d.nights[0].date}` : `${d.nights.length} poker nights`;
  return `Hi ${d.name}, you owe ${to ? `${to} ` : ""}${amount} for ${what}. You can pay here: ${payUrl}`;
}
