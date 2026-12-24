// Who owes the host, across every night that isn't settled. Pure, for /admin/owed.

import type { LedgerEntry } from "./ledger";

export type OwedNight = {
  gameId: string;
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
export function whoOwes(ledger: ReadonlyMap<string, LedgerEntry>): Debtor[] {
  const openPerGame = new Map<string, number>();
  ledger.forEach((e) => e.unsettled.forEach((n) => openPerGame.set(n.gameId, (openPerGame.get(n.gameId) ?? 0) + 1)));
  return [...ledger.values()]
    .filter((e) => e.outstandingPence < 0)
    .map((e) => ({
      name: e.displayName,
      owesPence: -e.outstandingPence,
      dueBackPence: e.unsettled.reduce((sum, n) => sum + Math.max(0, n.pence), 0),
      nights: e.unsettled.map((n) => ({ gameId: n.gameId, date: n.date, pence: n.pence, lastOne: openPerGame.get(n.gameId) === 1 })),
    }))
    .sort((a, b) => b.owesPence - a.owesPence || a.name.localeCompare(b.name));
}

/** The WhatsApp message to one player. */
export function owedMessage(d: Pick<Debtor, "name" | "nights">, amount: string, payUrl: string): string {
  const what = d.nights.length === 1 ? `poker on ${d.nights[0].date}` : `${d.nights.length} poker nights`;
  return `Hi ${d.name}, you owe ${amount} for ${what}. You can pay here: ${payUrl}`;
}
