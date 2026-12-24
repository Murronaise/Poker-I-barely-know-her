import { typedNumber } from "./money";

// Side pots: who can win what when people are all in for different amounts.
// Pure and in whole pence. The sheet that uses it is SidePotsSheet.tsx.

export type HandBet = {
  name: string;
  /** Everything they've put in on this hand, in pence. */
  pence: number;
  folded: boolean;
};

export type Pot = {
  /** Stays the same while the same people can win it, so a chosen winner isn't lost. */
  key: string;
  pence: number;
  /** Who can win it. */
  players: string[];
};

export type SidePots = {
  /** The main pot first, then the side pots. */
  pots: Pot[];
  /** The part of the biggest bet nobody matched. It goes straight back. */
  back: { name: string; pence: number } | null;
};

export function splitPots(bets: HandBet[]): SidePots {
  const inHand = bets.filter((b) => Number.isFinite(b.pence) && b.pence > 0).map((b) => ({ ...b }));
  if (!inHand.some((b) => !b.folded)) return { pots: [], back: null };

  // Nobody can win more from someone than that person put in.
  let back: SidePots["back"] = null;
  const [top, second] = [...inHand].sort((a, b) => b.pence - a.pence);
  const over = top.pence - (second?.pence ?? 0);
  if (over > 0 && !top.folded) {
    back = { name: top.name, pence: over };
    top.pence -= over;
  }

  const levels = [...new Set(inHand.filter((b) => !b.folded && b.pence > 0).map((b) => b.pence))].sort((a, b) => a - b);
  const pots: Pot[] = [];
  let from = 0;
  levels.forEach((level, i) => {
    // Anything a folded player put in above the last level still has to be won by someone.
    const to = i === levels.length - 1 ? Infinity : level;
    const pence = inHand.reduce((sum, b) => sum + Math.max(0, Math.min(b.pence, to) - from), 0);
    const players = inHand.filter((b) => !b.folded && b.pence >= level).map((b) => b.name);
    pots.push({ key: players.join("|"), pence, players });
    from = level;
  });
  return { pots, back };
}

/** Who has won each pot. With only one player left in it, there's nothing to choose. */
export function winnersOf(pot: Pot, chosen: Record<string, string[]>): string[] {
  if (pot.players.length === 1) return pot.players;
  return (chosen[pot.key] ?? []).filter((n) => pot.players.includes(n));
}

export type PayOut = {
  /** What to push to each player, biggest first. Includes any bet that goes back. */
  each: { name: string; pence: number }[];
  /** Too small to split with these chips. It goes to the first winner left of the dealer. */
  oddPence: number;
  /** Every pot has a winner. */
  done: boolean;
};

/** `chipPence` is the smallest chip on the table: a split can't be finer than that. */
export function payOut({ pots, back }: SidePots, chosen: Record<string, string[]>, chipPence = 1): PayOut {
  const won = new Map<string, number>();
  const add = (name: string, pence: number) => won.set(name, (won.get(name) ?? 0) + pence);
  const unit = Math.max(1, Math.round(chipPence));
  let oddPence = 0;
  let done = pots.length > 0;
  for (const pot of pots) {
    const winners = winnersOf(pot, chosen);
    if (winners.length === 0) {
      done = false;
      continue;
    }
    const share = winners.length === 1 ? pot.pence : Math.floor(pot.pence / winners.length / unit) * unit;
    winners.forEach((name) => add(name, share));
    oddPence += pot.pence - share * winners.length;
  }
  if (back) add(back.name, back.pence);
  const each = [...won].map(([name, pence]) => ({ name, pence })).sort((a, b) => b.pence - a.pence);
  return { each, oddPence, done };
}

/** "12.50", "12,5" or "1,250" to pence; null when it isn't an amount, or has part-pennies. */
export function penceFromText(text: string): number | null {
  const pounds = typedNumber(text);
  if (Number.isNaN(pounds)) return null;
  const pence = Math.round(pounds * 100);
  return Math.abs(pounds * 100 - pence) < 1e-6 ? pence : null;
}
