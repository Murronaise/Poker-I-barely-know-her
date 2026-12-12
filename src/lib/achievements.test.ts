import { describe, expect, it } from "vitest";
import { evaluatePlayerAchievements } from "./achievements";
import type { HistoricalGame } from "./historical-games";

// Builds a single-game fixture. Players are [name, buyIn, cashOut, food?].
// evaluatePlayerAchievements re-sorts sessions by date internally, so the
// order games are passed in here doesn't matter — only the dates do.
const g = (
  id: string,
  date: string,
  players: [string, number, number, number?][],
): HistoricalGame => ({
  id,
  date,
  playedAt: date,
  duration: "3h",
  blinds: "",
  totalPot: 0,
  location: "",
  players: players.map(([name, buyIn, cashOut, food = 0]) => ({ name, buyIn, cashOut, food })),
});

const find = (games: HistoricalGame[], player: string, id: string) => {
  const a = evaluatePlayerAchievements(player, games).find((x) => x.id === id);
  if (!a) throw new Error(`no achievement with id ${id}`);
  return a;
};

// Unique ascending "YYYY-MM-DD" dates, far enough from real session data.
function dateAt(i: number): string {
  const d = new Date(2020, 0, 1 + i);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

describe("Grand Slam", () => {
  it("unlocks on a +£100 session, not before", () => {
    const warmup = g("1", dateAt(0), [["Alice", 50, 90]]); // net +40
    const big = g("2", dateAt(1), [["Alice", 50, 150]]); // net +100
    expect(find([warmup], "Alice", "grand-slam").unlocked).toBe(false);
    const after = find([warmup, big], "Alice", "grand-slam");
    expect(after.unlocked).toBe(true);
    expect(after.unlockedAt).toBe(dateAt(1));
  });
});

describe("Bad Beat", () => {
  it("unlocks on a -£50 session, not before", () => {
    const warmup = g("1", dateAt(0), [["Bob", 50, 20]]); // net -30
    const bust = g("2", dateAt(1), [["Bob", 50, 0]]); // net -50
    expect(find([warmup], "Bob", "bad-beat").unlocked).toBe(false);
    const after = find([warmup, bust], "Bob", "bad-beat");
    expect(after.unlocked).toBe(true);
    expect(after.unlockedAt).toBe(dateAt(1));
  });
});

describe("Death March", () => {
  it("requires 5 losses in a row, not 4", () => {
    const loss = (i: number) => g(`l${i}`, dateAt(i), [["Cara", 20, 10]]); // net -10
    const fourLosses = [0, 1, 2, 3].map(loss);
    expect(find(fourLosses, "Cara", "death-march").unlocked).toBe(false);
    const fiveLosses = [...fourLosses, loss(4)];
    const after = find(fiveLosses, "Cara", "death-march");
    expect(after.unlocked).toBe(true);
    expect(after.unlockedAt).toBe(dateAt(4));
  });
});

describe("session-count thresholds", () => {
  const sessions = (n: number) =>
    Array.from({ length: n }, (_, i) => g(`s${i}`, dateAt(i), [["Dee", 10, 10]]));

  it("The Regular needs 50 tracked sessions", () => {
    expect(find(sessions(49), "Dee", "the-regular").unlocked).toBe(false);
    expect(find(sessions(50), "Dee", "the-regular").unlocked).toBe(true);
  });

  it("Marathon Man needs 100 tracked sessions", () => {
    expect(find(sessions(99), "Dee", "marathon-man").unlocked).toBe(false);
    expect(find(sessions(100), "Dee", "marathon-man").unlocked).toBe(true);
  });
});

describe("Dinner's On Me", () => {
  it("triggers when food spend beats the buy-in, not on a 0/0 session", () => {
    const zeroZero = g("1", dateAt(0), [["Eve", 0, 0, 0]]);
    expect(find([zeroZero], "Eve", "dinners-on-me").unlocked).toBe(false);

    const trigger = g("2", dateAt(1), [["Eve", 20, 20, 25]]); // food 25 > buyIn 20
    const after = find([zeroZero, trigger], "Eve", "dinners-on-me");
    expect(after.unlocked).toBe(true);
    expect(after.unlockedAt).toBe(dateAt(1));
  });
});

describe("Steady Hand", () => {
  it("needs 3 non-consecutive break-even sessions and unlocks on the 3rd's date", () => {
    const games = [
      g("1", dateAt(0), [["Fay", 50, 50]]), // net 0 — qualifies
      g("2", dateAt(1), [["Fay", 50, 20]]), // net -30 — breaks the run, doesn't matter (non-consecutive allowed)
      g("3", dateAt(2), [["Fay", 50, 49]]), // net -1 — qualifies (2nd)
      g("4", dateAt(3), [["Fay", 50, 100]]), // net +50 — not qualifying
      g("5", dateAt(4), [["Fay", 50, 51]]), // net +1 — qualifies (3rd)
    ];
    expect(find(games.slice(0, 4), "Fay", "steady-hand").unlocked).toBe(false);
    const after = find(games, "Fay", "steady-hand");
    expect(after.unlocked).toBe(true);
    expect(after.unlockedAt).toBe(dateAt(4));
  });
});

describe("cumulative thresholds", () => {
  it("The Whale needs £1,000 of cumulative buy-ins", () => {
    const under = [g("1", dateAt(0), [["Gus", 999, 999]])];
    expect(find(under, "Gus", "the-whale").unlocked).toBe(false);
    const over = [...under, g("2", dateAt(1), [["Gus", 1, 1]])];
    expect(find(over, "Gus", "the-whale").unlocked).toBe(true);
  });

  it("The Philanthropist needs £200 of cumulative food spend", () => {
    const under = [g("1", dateAt(0), [["Gus", 10, 10, 199]])];
    expect(find(under, "Gus", "the-philanthropist").unlocked).toBe(false);
    const over = [...under, g("2", dateAt(1), [["Gus", 10, 10, 1]])];
    expect(find(over, "Gus", "the-philanthropist").unlocked).toBe(true);
  });
});

describe("Clean Sweep", () => {
  it("ignores a perfect year with fewer than 3 sessions", () => {
    const games = [
      g("a", "2024-01-01", [["Hank", 20, 30]]), // net +10
      g("b", "2024-02-01", [["Hank", 20, 25]]), // net +5
    ];
    expect(find(games, "Hank", "clean-sweep").unlocked).toBe(false);
  });

  it("requires every session in the year to be net >=0, and picks the earliest qualifying year's last session", () => {
    const games = [
      // 2024: 2 perfect sessions — too few to count.
      g("a", "2024-01-01", [["Hank", 20, 30]]),
      g("b", "2024-02-01", [["Hank", 20, 25]]),
      // 2025: 3 sessions but one loss — not a sweep.
      g("c", "2025-01-01", [["Hank", 20, 30]]),
      g("d", "2025-02-01", [["Hank", 20, 10]]), // loss
      g("e", "2025-03-01", [["Hank", 20, 30]]),
      // 2026: 3 perfect sessions — a clean sweep.
      g("f", "2026-01-01", [["Hank", 20, 30]]),
      g("g", "2026-02-01", [["Hank", 20, 20]]), // net 0, still counts as a win
      g("h", "2026-03-01", [["Hank", 20, 40]]),
    ];
    const after = find(games, "Hank", "clean-sweep");
    expect(after.unlocked).toBe(true);
    expect(after.unlockedAt).toBe("2026-03-01");
  });
});
