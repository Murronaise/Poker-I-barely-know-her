import type { HistoricalGame } from "./historical-games";

// The standings after every night, for the replay on the Leaderboards page.
// The server sends the bare nights; the phone adds them up.

/** One night: who played and what they won or lost, in pence. */
export type ReplayNight = { id: string; date: string; nets: [player: string, pence: number][] };

export type ReplayRow = {
  player: string;
  /** Their running total, in pence. */
  total: number;
  /** What they won or lost on this night. Null when they weren't there. */
  change: number | null;
  rank: number;
  /** Places gained since the night before. 0 if they've only just joined. */
  moved: number;
};

export type ReplayFrame = {
  id: string;
  date: string;
  headline: string;
  rows: ReplayRow[];
};

/** The nights, oldest first. `games` comes newest first, like everywhere else. */
export function replayNights(games: HistoricalGame[]): ReplayNight[] {
  return [...games].reverse().flatMap((g) => {
    const nets = g.players.map((p): [string, number] => [p.name, Math.round((p.cashOut - p.buyIn) * 100)]);
    return nets.length > 0 ? [{ id: g.id, date: g.date, nets }] : [];
  });
}

/** What to say about a night: the biggest thing that happened to the top of the table. */
function headline(rows: ReplayRow[], before: ReplayFrame | undefined): string {
  const leader = rows[0].player;
  const was = before?.rows[0].player;
  if (!was) return `${leader} wins the first one`;
  if (leader !== was) {
    const led = before.rows.find((r) => r.player === leader);
    return led ? `${leader} takes the lead` : `${leader} turns up and goes straight to the top`;
  }
  const climber = rows.reduce((best, r) => (r.moved > best.moved ? r : best), rows[0]);
  if (climber.moved >= 3) return `${climber.player} jumps ${climber.moved} places`;
  const joined = rows.filter((r) => !before.rows.some((b) => b.player === r.player)).map((r) => r.player);
  if (joined.length === 1) return `${joined[0]}'s first night`;
  const winner = rows.reduce((best, r) => ((r.change ?? -Infinity) > (best.change ?? -Infinity) ? r : best), rows[0]);
  return winner.player === leader ? `${leader} pulls further ahead` : `${winner.player} wins it, ${leader} still leads`;
}

/** The table after each night. Only people who've played by then are in it. */
export function replayFrames(nights: ReplayNight[]): ReplayFrame[] {
  const totals = new Map<string, number>();
  // A name can be spelled with different capitals on different nights; the latest spelling wins.
  const names = new Map<string, string>();
  const frames: ReplayFrame[] = [];
  for (const night of nights) {
    const tonight = new Map<string, number>();
    for (const [player, pence] of night.nets) {
      const key = player.toLowerCase();
      names.set(key, player);
      tonight.set(key, (tonight.get(key) ?? 0) + pence);
      totals.set(key, (totals.get(key) ?? 0) + pence);
    }
    const before = frames.at(-1);
    const ranks = new Map(before?.rows.map((r) => [r.player.toLowerCase(), r.rank]));
    const rows = [...totals]
      .map(([key, total]) => ({ key, player: names.get(key)!, total }))
      .sort((a, b) => b.total - a.total || a.player.localeCompare(b.player))
      .map(({ key, player, total }, i): ReplayRow => ({
        player,
        total,
        change: tonight.get(key) ?? null,
        rank: i + 1,
        moved: ranks.has(key) ? ranks.get(key)! - (i + 1) : 0,
      }));
    frames.push({ id: night.id, date: night.date, headline: headline(rows, before), rows });
  }
  return frames;
}

/** The lowest and highest anyone has ever been, always with zero in between, so every night shares one scale. */
export function replayScale(frames: ReplayFrame[]): { low: number; high: number } {
  let low = 0;
  let high = 0;
  for (const f of frames) for (const r of f.rows) {
    low = Math.min(low, r.total);
    high = Math.max(high, r.total);
  }
  return { low, high: high === low ? low + 1 : high };
}

/** How long each night stays up: unhurried for a handful, and about 40 seconds in all for a long history. */
export const replayStepMs = (nights: number) => Math.round(Math.min(2400, Math.max(650, 40_000 / Math.max(1, nights))));
