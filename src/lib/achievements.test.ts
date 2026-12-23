import { describe, expect, it } from "vitest";
import { achievementHolders, cabinetOrder, evaluatePlayerAchievements, newlyEarned, whoElseHasIt } from "./achievements";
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

const find = (games: HistoricalGame[], player: string, id: string, now = new Date(2026, 5, 15)) => {
  const a = evaluatePlayerAchievements(player, games, now).find((x) => x.id === id);
  if (!a) throw new Error(`no achievement with id ${id}`);
  return a;
};

// Unique ascending "YYYY-MM-DD" dates, far enough from real session data.
function dateAt(i: number): string {
  const d = new Date(2020, 0, 1 + i);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

describe("Ton Up", () => {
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

describe("Long Walk Home", () => {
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

  it("Centurion needs 100 tracked sessions", () => {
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

  it("Frequent Fryer needs £200 of cumulative food spend", () => {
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

  it("requires every session in the year to be a win (above £0), and picks the earliest qualifying year's last session", () => {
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
      g("g", "2026-02-01", [["Hank", 20, 25]]), // net +5
      g("h", "2026-03-01", [["Hank", 20, 40]]),
    ];
    const after = find(games, "Hank", "clean-sweep");
    expect(after.unlocked).toBe(true);
    expect(after.unlockedAt).toBe("2026-03-01");
  });
});

// ---------------------------------------------------------------------------
// B12: "win" means net strictly above £0. A break-even night is neither a win
// nor a loss, and the lifetime-total badges never un-earn themselves.
// ---------------------------------------------------------------------------

describe("break-even nights are not wins", () => {
  it("First Blood needs a first session above £0, not break-even", () => {
    const breakEvenFirst = [g("1", dateAt(0), [["Ivy", 20, 20]]), g("2", dateAt(1), [["Ivy", 20, 40]])];
    expect(find(breakEvenFirst, "Ivy", "first-blood").unlocked).toBe(false);
    const winFirst = [g("1", dateAt(0), [["Ivy", 20, 21]])];
    expect(find(winFirst, "Ivy", "first-blood").unlocked).toBe(true);
  });

  it("a break-even night breaks a Hat Trick (win, win, break-even, win)", () => {
    const games = [
      g("1", dateAt(0), [["Jon", 20, 30]]),
      g("2", dateAt(1), [["Jon", 20, 30]]),
      g("3", dateAt(2), [["Jon", 20, 20]]), // break-even
      g("4", dateAt(3), [["Jon", 20, 30]]),
    ];
    expect(find(games, "Jon", "hat-trick").unlocked).toBe(false);
    games.push(g("5", dateAt(4), [["Jon", 20, 30]]), g("6", dateAt(5), [["Jon", 20, 30]]));
    expect(find(games, "Jon", "hat-trick").unlocked).toBe(true);
  });

  it("a break-even night is not a loss either, so it breaks The Tank's losing run", () => {
    const games = [
      g("1", dateAt(0), [["Kit", 20, 10]]),
      g("2", dateAt(1), [["Kit", 20, 10]]),
      g("3", dateAt(2), [["Kit", 20, 20]]), // break-even
      g("4", dateAt(3), [["Kit", 20, 10]]),
    ];
    expect(find(games, "Kit", "the-tank").unlocked).toBe(false);
  });

  it("Clean Sweep fails if one night of the year was break-even", () => {
    const games = [
      g("a", "2026-01-01", [["Lou", 20, 30]]),
      g("b", "2026-02-01", [["Lou", 20, 20]]), // break-even
      g("c", "2026-03-01", [["Lou", 20, 30]]),
    ];
    expect(find(games, "Lou", "clean-sweep").unlocked).toBe(false);
  });

  it("floating-point dust around £0 still counts as break-even", () => {
    // 0.1 + 0.2 - 0.3 is not exactly 0 in floating point.
    const games = [g("1", dateAt(0), [["Mia", 0.3, 0.1 + 0.2]])];
    expect(find(games, "Mia", "first-blood").unlocked).toBe(false);
  });
});

describe("In The Black", () => {
  // +10, +10, +10, +10, +10 -> total +50 after 5 sessions.
  const fiveWins = (name: string) =>
    [0, 1, 2, 3, 4].map((i) => g(`w${i}`, dateAt(i), [[name, 20, 30]]));

  it("unlocks on the 5th session once the lifetime total is above £0, dated that night", () => {
    const a = find(fiveWins("Ned"), "Ned", "in-the-black");
    expect(a.unlocked).toBe(true);
    expect(a.unlockedAt).toBe(dateAt(4));
  });

  it("needs 5 sessions, not 4", () => {
    expect(find(fiveWins("Ned").slice(0, 4), "Ned", "in-the-black").unlocked).toBe(false);
  });

  it("is not unlocked when the lifetime total is only break-even", () => {
    const games = [0, 1, 2, 3, 4].map((i) => g(`b${i}`, dateAt(i), [["Oli", 20, 20]]));
    expect(find(games, "Oli", "in-the-black").unlocked).toBe(false);
  });

  it("stays earned, with its original date, after a big losing night drops the total below £0", () => {
    const games = [...fiveWins("Pat"), g("big-loss", dateAt(5), [["Pat", 100, 0]])]; // total -50
    const a = find(games, "Pat", "in-the-black");
    expect(a.unlocked).toBe(true);
    expect(a.unlockedAt).toBe(dateAt(4));
  });

  it("is dated the night the total first went above £0, not the latest game", () => {
    // -10, -10, -10, -10, +45 (total +5 on the 5th), then +10.
    const games = [
      g("1", dateAt(0), [["Quin", 20, 10]]),
      g("2", dateAt(1), [["Quin", 20, 10]]),
      g("3", dateAt(2), [["Quin", 20, 10]]),
      g("4", dateAt(3), [["Quin", 20, 10]]),
      g("5", dateAt(4), [["Quin", 20, 65]]),
      g("6", dateAt(5), [["Quin", 20, 30]]),
    ];
    const a = find(games, "Quin", "in-the-black");
    expect(a.unlocked).toBe(true);
    expect(a.unlockedAt).toBe(dateAt(4));
  });
});

describe("Late Bloomer", () => {
  it("needs a LOST first session; a break-even start doesn't count", () => {
    const games = [
      g("1", dateAt(0), [["Rae", 20, 20]]), // break-even first night
      ...[1, 2, 3, 4].map((i) => g(`w${i}`, dateAt(i), [["Rae", 20, 30]])),
    ];
    expect(find(games, "Rae", "comeback-kid").unlocked).toBe(false);
  });

  it("unlocks the night the total first goes above £0 and stays earned after a later dip", () => {
    const games = [
      g("1", dateAt(0), [["Sam", 20, 10]]), // -10
      g("2", dateAt(1), [["Sam", 20, 30]]), // 0
      g("3", dateAt(2), [["Sam", 20, 30]]), // +10
      g("4", dateAt(3), [["Sam", 20, 30]]), // +20
      g("5", dateAt(4), [["Sam", 20, 30]]), // +30 -> first time above £0 with 5+ sessions
      g("6", dateAt(5), [["Sam", 100, 0]]), // -70 total
    ];
    const a = find(games, "Sam", "comeback-kid");
    expect(a.unlocked).toBe(true);
    expect(a.unlockedAt).toBe(dateAt(4));
  });
});

describe("newlyEarned", () => {
  it("does not announce In The Black again after it was earned and the total dipped", () => {
    const base = [0, 1, 2, 3, 4].map((i) => g(`w${i}`, dateAt(i), [["Tia", 20, 30]]));
    const dip = g("dip", dateAt(5), [["Tia", 100, 0]]);
    const recover = g("recover", dateAt(6), [["Tia", 20, 200]]); // back above £0
    // games are most-recent-first
    const before = [dip, ...base];
    const after = [recover, dip, ...base];
    const earned = newlyEarned(before, after);
    expect(earned.some((e) => e.achievement.id === "in-the-black")).toBe(false);
  });
});

describe("how close a badge is", () => {
  const nights = (nets: number[], name = "Una") => nets.map((net, i) => g(`n${i}`, dateAt(i), [[name, 50, 50 + net]]));
  const soFar = (games: HistoricalGame[], id: string) => find(games, "Una", id).soFar;

  it("says nothing for someone who hasn't played", () => {
    for (const badge of evaluatePlayerAchievements("Nobody", [])) {
      expect([badge.id, badge.unlocked, badge.progress, badge.soFar]).toEqual([badge.id, false, 0, null]);
    }
  });

  it("counts nights", () => {
    const seven = nights([1, -1, 1, -1, 1, -1, 1]);
    expect(soFar(seven, "iron-stomach")).toBe("7 of 10 nights");
    expect(find(seven, "Una", "iron-stomach").progress).toBeCloseTo(0.7);
    expect(soFar(seven, "marathon-man")).toBe("7 of 100 nights");
  });

  it("counts the best run, not the latest one", () => {
    expect(soFar(nights([5, 5, -5, 5]), "hat-trick")).toBe("2 of 3 in a row");
    expect(soFar(nights([-5, -5]), "hat-trick")).toBe(null);
  });

  it("rounds money down, so a badge that's 1p short never looks earned", () => {
    const food = (...amounts: number[]) => amounts.map((f, i) => g(`f${i}`, dateAt(i), [["Una", 20, 20, f]]));
    expect(find(food(49.99), "Una", "foodie")).toMatchObject({ unlocked: false, soFar: "£49 of £50" });
    // 16.7 + 16.65 + 16.65 comes to 49.99999999999999 if it isn't kept to the penny.
    expect(find(food(16.7, 16.65, 16.65), "Una", "foodie").unlocked).toBe(true);
    expect(soFar(food(0.4), "foodie")).toBe(null);
  });

  it("puts a comma in thousands", () => {
    const games = [g("1", dateAt(0), [["Una", 999.5, 0]])];
    expect(soFar(games, "the-whale")).toBe("£999 of £1,000");
  });

  it("counts nights towards In The Black, then what's left to win back", () => {
    expect(soFar(nights([-20, -20]), "in-the-black")).toBe("2 of 5 nights");
    expect(soFar(nights([-20, -20, -20, -20, 1.5]), "in-the-black")).toBe("£79 to go");
    expect(soFar(nights([0, 0, 0, 0, 0]), "in-the-black")).toBe("£1 to go");
  });

  it("owns up when a first night means a badge can't be earned", () => {
    expect(soFar(nights([-5]), "first-blood")).toBe("Missed it");
    expect(soFar(nights([5]), "comeback-kid")).toBe("Missed it");
    expect(soFar(nights([-5]), "comeback-kid")).toBe("1 of 5 nights");
  });

  it("only counts this year towards a Clean Sweep", () => {
    const games = [
      g("1", "2025-01-01", [["Una", 20, 30]]),
      g("2", "2025-02-01", [["Una", 20, 30]]),
      g("3", "2026-01-01", [["Una", 20, 30]]),
    ];
    expect(soFar(games, "clean-sweep")).toBe("1 of 3 nights");
    expect(soFar([...games, g("4", "2026-02-01", [["Una", 20, 0]])], "clean-sweep")).toBe(null);
    // Come January, last year's nights are no help.
    expect(find(games, "Una", "clean-sweep", new Date(2027, 0, 1)).soFar).toBe(null);
  });

  it("shows the night that came closest to Dinner's On Me", () => {
    const games = [
      g("1", dateAt(0), [["Una", 25, 0, 14.5]]),
      g("2", dateAt(1), [["Una", 60, 0, 20]]),
    ];
    expect(soFar(games, "dinners-on-me")).toBe("£14 food, £25 poker");
  });
});

describe("the badge cabinet", () => {
  // Wins the first night, then loses twice: First Blood earned, a run of two towards The Tank.
  const games = [
    g("3", dateAt(2), [["Vic", 20, 10]]),
    g("2", dateAt(1), [["Vic", 20, 10], ["Wes", 20, 30]]),
    g("1", dateAt(0), [["Vic", 20, 30], ["Wes", 20, 10], ["Xan", 20, 40]]),
  ];

  it("puts earned badges first, then the closest, and the ones out of reach last", () => {
    const order = cabinetOrder(evaluatePlayerAchievements("Vic", games));
    expect(order).toHaveLength(21);
    expect(order[0].id).toBe("first-blood");
    expect(order[1].id).toBe("the-tank");
    expect(order.at(-1)!.id).toBe("comeback-kid");
    const locked = order.slice(1, -1).map((b) => b.progress);
    expect(locked).toEqual([...locked].sort((a, b) => b - a));
  });

  it("puts the newest earned badge first", () => {
    const five = [0, 1, 2, 3, 4].map((i) => g(`w${i}`, dateAt(i), [["Yas", 20, 30]])).reverse();
    const earned = cabinetOrder(evaluatePlayerAchievements("Yas", five)).filter((b) => b.unlocked);
    const dates = earned.map((b) => b.unlockedAtKey!);
    expect(dates.length).toBeGreaterThan(3);
    expect(dates).toEqual([...dates].sort().reverse());
    expect(earned.at(-1)!.id).toBe("first-blood");
  });

  it("lists who has a badge, first to earn it first", () => {
    expect(achievementHolders("first-blood", games)).toEqual(["Vic", "Xan"]);
    const later = [g("4", dateAt(3), [["Abe", 20, 40]]), ...games];
    expect(achievementHolders("first-blood", later)).toEqual(["Vic", "Xan", "Abe"]);
    expect(achievementHolders("the-whale", games)).toEqual([]);
  });

  it("counts one person once, however their name was typed", () => {
    const typed = [g("5", dateAt(4), [["vic", 20, 30]]), ...games];
    expect(achievementHolders("first-blood", typed)).toEqual(["vic", "Xan"]);
  });

  it("says who else has it", () => {
    expect(whoElseHasIt([], true)).toBe("Nobody else has it yet");
    expect(whoElseHasIt([], false)).toBe("Nobody has it yet");
    expect(whoElseHasIt(["Abe"], true)).toBe("Abe has it too");
    expect(whoElseHasIt(["Abe"], false)).toBe("Abe has it");
    expect(whoElseHasIt(["Abe", "Vic", "Wes"], false)).toBe("Abe, Vic and Wes have it");
    expect(whoElseHasIt(["Abe", "Vic", "Wes", "Xan"], true)).toBe("Abe, Vic and 2 others have it too");
  });
});
