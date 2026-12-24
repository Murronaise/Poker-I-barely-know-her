// Two phones on one live table, each with something the other hasn't got. This
// puts the two together, but only when it can't be wrong: both have to have
// started from the same saved table and changed different things. If they
// touched the same person, the host has to choose.

import { newestFirst, type LiveGameSnapshot } from "./live-game-store";

type Player = LiveGameSnapshot["players"][number];
type Event = LiveGameSnapshot["events"][number];

/** Same contents, whatever order the database handed the keys back in. */
export function same(a: unknown, b: unknown): boolean {
  if (Object.is(a, b)) return true;
  if (!a || !b || typeof a !== "object" || typeof b !== "object" || Array.isArray(a) !== Array.isArray(b)) return false;
  const x = a as Record<string, unknown>;
  const y = b as Record<string, unknown>;
  return [...new Set([...Object.keys(x), ...Object.keys(y)])].every((k) => same(x[k], y[k]));
}

const keyOf = (name: string) => name.trim().toLowerCase();
const byName = (list: Player[]) => new Map(list.map((p) => [keyOf(p.name), p]));
const sameEvent = (a: Event, b: Event) => a.ts === b.ts && a.type === b.type && a.label === b.label;

/** What both can agree on for one thing, or `clash`. */
function agree<T>(base: T, mine: T, theirs: T): { value: T } | "clash" {
  if (same(mine, theirs) || same(base, theirs)) return { value: mine };
  return same(base, mine) ? { value: theirs } : "clash";
}

const clockOf = (t: LiveGameSnapshot["timer"]) => ({
  max: t.maxTime,
  on: t.isRunning,
  at: t.isRunning ? t.endsAt : (t.remainingMs ?? t.timeLeft * 1000),
});

/**
 * Both phones' changes in one table, or null if they can't safely be joined.
 * `base` is the last table the two had in common.
 */
export function joinLiveGames(
  base: LiveGameSnapshot,
  mine: LiveGameSnapshot,
  theirs: LiveGameSnapshot,
  now = Date.now(),
): LiveGameSnapshot | null {
  // Points nights keep their stacks elsewhere in the table, so they have to choose.
  if (base.points || mine.points || theirs.points) return null;
  // Nor a tournament: places and prizes depend on the order people went out.
  if (base.tournament || mine.tournament || theirs.tournament) return null;

  // What each has written in the log since.
  const added = (list: Event[]) => list.filter((e) => !base.events.some((b) => sameEvent(b, e)));
  if (!base.events.every((b) => mine.events.some((e) => sameEvent(b, e)) && theirs.events.some((e) => sameEvent(b, e)))) return null;
  const myNews = added(mine.events);
  const theirNews = added(theirs.events).filter((e) => !myNews.some((m) => sameEvent(m, e)));
  // The same person on both: one rebuy noted twice, or two? Only the host knows.
  const touched = new Set(myNews.filter((e) => e.player).map((e) => keyOf(e.player!)));
  if (theirNews.some((e) => e.player && touched.has(keyOf(e.player)))) return null;

  const was = byName(base.players);
  const here = byName(mine.players);
  const there = byName(theirs.players);
  const players: Player[] = [];
  for (const key of new Set([...here.keys(), ...there.keys()])) {
    const b = was.get(key);
    const m = here.get(key);
    const t = there.get(key);
    if (!m || !t) {
      const only = (m ?? t)!;
      // New on one phone: keep them. Taken off on one: fine if the other left them alone.
      if (!b) players.push(only);
      else if (!same({ ...only, avatar_url: 0 }, { ...b, avatar_url: 0 })) return null;
      continue;
    }
    // Sat down on both at once.
    if (!b && !same({ ...m, avatar_url: 0 }, { ...t, avatar_url: 0 })) return null;
    const from = b ?? m;
    const buyIn = agree(from.buyIn, m.buyIn, t.buyIn);
    const food = agree(from.foodSpend, m.foodSpend, t.foodSpend);
    const out = agree(from.cashOut, m.cashOut, t.cashOut);
    if (buyIn === "clash" || food === "clash" || out === "clash") return null;
    // One phone bought them back in while the other cashed them out.
    if (!same(from.buyIn, buyIn.value) && !same(from.cashOut, out.value)) {
      const oneDidBoth = [m, t].some((p) => same(p.buyIn, buyIn.value) && same(p.cashOut, out.value));
      if (!oneDidBoth) return null;
    }
    players.push({ ...m, buyIn: buyIn.value, foodSpend: food.value, cashOut: out.value });
  }

  const seating = agree(base.seating, mine.seating, theirs.seating);
  const chips = agree(base.chips, mine.chips, theirs.chips);
  const look = agree(base.look, mine.look, theirs.look);
  if (seating === "clash" || chips === "clash") return null;

  // The clock, blinds and plan go together: theirs only if this phone left them alone.
  const clock = (s: LiveGameSnapshot) => [clockOf(s.timer), s.blinds, s.schedule];
  const { timer, blinds, schedule } = same(clock(base), clock(mine)) ? theirs : mine;

  // Their news goes after ours, keeping any "this undoes that" links right.
  let id = Math.max(0, ...mine.events.map((e) => e.id));
  const newId = new Map<number, number>();
  const moved = [...theirNews]
    .sort((a, b) => a.id - b.id)
    .map((e) => {
      newId.set(e.id, ++id);
      return { ...e, id, ...(e.reverts !== undefined ? { reverts: newId.get(e.reverts) ?? e.reverts } : {}) };
    });

  const joined: LiveGameSnapshot = {
    ...mine,
    updatedAt: Math.max(now, (mine.updatedAt ?? 0) + 1, (theirs.updatedAt ?? 0) + 1),
    players,
    // The table keeps its log newest first.
    events: newestFirst([...mine.events, ...moved]),
    timer,
    blinds,
  };
  const put = <K extends "seating" | "chips" | "look" | "schedule">(key: K, value: LiveGameSnapshot[K]) => {
    if (value === undefined) delete joined[key];
    else joined[key] = value;
  };
  put("seating", seating.value);
  put("chips", chips.value);
  put("look", look === "clash" ? mine.look : look.value);
  put("schedule", schedule);
  return joined;
}
