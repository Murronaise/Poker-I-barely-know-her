// "Pay each other instead": the fewest payments that square a night, without
// everything going through the host. Amounts are whole pence.

export type Balance = { name: string; /** Up is owed money, down owes it. */ pence: number };
export type DirectPayment = { from: string; to: string; pence: number };

/** Past this many people the exact answer takes too long, and a good one is found instead. */
const EXACT_UP_TO = 14;

/** Settle one group: whoever owes most pays whoever's owed most, until it's done. One fewer payment than people, at most. */
function settle(group: readonly Balance[]): DirectPayment[] {
  const owes = group.filter((b) => b.pence < 0).map((b) => ({ name: b.name, left: -b.pence }));
  const owed = group.filter((b) => b.pence > 0).map((b) => ({ name: b.name, left: b.pence }));
  const biggest = (list: { left: number }[]) => list.sort((a, b) => b.left - a.left);
  const out: DirectPayment[] = [];
  while (owes.length > 0 && owed.length > 0) {
    biggest(owes);
    biggest(owed);
    const pence = Math.min(owes[0].left, owed[0].left);
    out.push({ from: owes[0].name, to: owed[0].name, pence });
    owes[0].left -= pence;
    owed[0].left -= pence;
    if (owes[0].left === 0) owes.shift();
    if (owed[0].left === 0) owed.shift();
  }
  return out;
}

/**
 * The fewest payments, or null when the balances don't come to nothing. Every
 * group of people who square up among themselves saves one payment, so this
 * finds the most groups there can be.
 */
export function fewestPayments(balances: readonly Balance[]): DirectPayment[] | null {
  const people = balances.filter((b) => b.pence !== 0);
  if (people.reduce((n, b) => n + b.pence, 0) !== 0 || people.some((b) => !Number.isInteger(b.pence))) return null;
  const n = people.length;
  if (n === 0) return [];
  if (n > EXACT_UP_TO) return settle(people);

  const all = (1 << n) - 1;
  const sum = new Float64Array(all + 1);
  // Adding people one at a time: how many times it can pass through nothing owed, and who was added last.
  const groups = new Int8Array(all + 1);
  const last = new Int8Array(all + 1).fill(-1);
  for (let set = 1; set <= all; set++) {
    const low = 31 - Math.clz32(set & -set);
    sum[set] = sum[set & (set - 1)] + people[low].pence;
    let best = -1;
    for (let i = 0; i < n; i++) {
      if (!(set & (1 << i))) continue;
      const before = groups[set ^ (1 << i)];
      if (before > best) {
        best = before;
        last[set] = i;
      }
    }
    groups[set] = best + (sum[set] === 0 ? 1 : 0);
  }
  const out: DirectPayment[] = [];
  let group: Balance[] = [];
  for (let set = all; set !== 0; set ^= 1 << last[set]) {
    if (sum[set] === 0 && group.length > 0) {
      out.push(...settle(group));
      group = [];
    }
    group.push(people[last[set]]);
  }
  out.push(...settle(group));
  return out.sort((a, b) => b.pence - a.pence);
}

/** Everybody's balance on what's still unpaid. The host is whatever's left over. */
export function unpaidBalances(
  host: string,
  owing: readonly { name: string; pence: number }[],
  owed: readonly { name: string; pence: number }[],
): Balance[] {
  const rows = [...owing.map((o) => ({ name: o.name, pence: -o.pence })), ...owed.map((o) => ({ name: o.name, pence: o.pence }))];
  return [...rows, { name: host, pence: 0 - rows.reduce((n, r) => n + r.pence, 0) }];
}
