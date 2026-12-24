import { describe, expect, it } from "vitest";
import { buildMyDataCsv, MY_DATA_HEADERS, POINTS_HEADERS, type MyPaymentRecord } from "./my-data-export";
import type { HistoricalGame, HistoricalPlayer } from "./historical-games";

const game = (id: string, playedAt: string, players: HistoricalPlayer[]): HistoricalGame => ({
  id,
  date: playedAt,
  playedAt,
  duration: "3h 00m",
  blinds: "£0.10 / £0.20",
  totalPot: players.reduce((s, p) => s + p.buyIn, 0),
  location: "Test house",
  players,
});
const P = (name: string, buyIn: number, cashOut: number, food = 0): HistoricalPlayer => ({ name, buyIn, cashOut, food });

const lines = (csv: string) => csv.trimEnd().split("\r\n");
const cells = (line: string) => line.split(",");

describe("buildMyDataCsv", () => {
  const games = [
    game("g1", "2026-11-01", [P("Sam", 20, 35, 2), P("Toby", 20, 5)]),
    game("g2", "2026-11-15", [P("Sam", 20, 10), P("Toby", 10, 30)]),
    // Someone else's game — must never appear for Sam.
    game("g3", "2026-11-22", [P("Alex", 20, 40), P("Toby", 20, 0)]),
  ];

  it("writes only the caller's games, newest first, with the header first", () => {
    const out = lines(buildMyDataCsv({ games, keys: ["sam"], payments: [] }));
    expect(out[0]).toBe(MY_DATA_HEADERS.join(","));
    expect(out).toHaveLength(3); // header + two of Sam's games
    expect(cells(out[1])[0]).toBe("2026-11-15");
    expect(cells(out[2])[0]).toBe("2026-11-01");
    expect(out.join("\n")).not.toContain("Alex");
  });

  it("works out the balance after food, using the app's ledger rules", () => {
    const out = lines(buildMyDataCsv({ games, keys: ["sam"], payments: [] }));
    // 15 Nov: out 10 on a 20 buy-in → -10.00, no food.
    expect(cells(out[1])[7]).toBe("-10.00");
    // 1 Nov: 35 back on a 20 buy-in = +15, less 2 food = +13 owed to Sam.
    expect(cells(out[2])[7]).toBe("13.00");
    expect(cells(out[2])[8]).toBe("Not paid yet - owed to you");
  });

  it("marks a game paid, with the date and the amount recorded at the time", () => {
    const payments: MyPaymentRecord[] = [
      { game_id: "g2", player_key: "sam", settled_at: "2026-11-20T10:00:00Z", settled_amount_pence: -1000 },
    ];
    const out = lines(buildMyDataCsv({ games, keys: ["sam"], payments }));
    const row = cells(out[1]);
    expect(row[8]).toBe("Paid");
    expect(row[9]).toBe("2026-11-20");
    expect(row[10]).toBe("-10.00");
    expect(cells(out[2])[8]).toBe("Not paid yet - owed to you");
  });

  it("counts every roster name on the account (aliases), and ignores other players' payments", () => {
    const aliasGames = [game("g4", "2026-12-01", [P("Samuel", 20, 30)])];
    const payments: MyPaymentRecord[] = [
      { game_id: "g4", player_key: "alex", settled_at: "2026-12-02T10:00:00Z", settled_amount_pence: 500 },
    ];
    const out = lines(buildMyDataCsv({ games: aliasGames, keys: ["sam", "samuel"], payments }));
    expect(out).toHaveLength(2);
    expect(cells(out[1])[8]).toBe("Not paid yet - owed to you");
  });

  it("puts points nights in with the rest, and ignores a guest with the same name", () => {
    const night = (id: string, playedAt: string, guest: boolean) => ({
      id, playedAt, minutes: 90, location: "Test house", startingChips: 1000,
      players: [
        { name: "Toby", stacks: 1, chips: 3000 },
        { name: "Sam", stacks: 1, chips: 0, out: 2, ...(guest && { guest }) },
        { name: "Alex", stacks: 1, chips: 0, out: 1 },
      ],
    });
    const pointsNights = [night("p1", "2026-11-08T19:30:00Z", false), night("p2", "2026-11-09T19:30:00Z", true)];
    const out = lines(buildMyDataCsv({ games, keys: ["sam"], payments: [], pointsNights }));
    expect(out[0]).toBe([...MY_DATA_HEADERS, ...POINTS_HEADERS].join(","));
    expect(out.slice(1).map((l) => cells(l)[0])).toEqual(["2026-11-15", "2026-11-08", "2026-11-01"]);
    expect(out[2]).toContain("no money");
    expect(out[2].endsWith(",2 of 3,2")).toBe(true);
    expect(out[1].endsWith(",,")).toBe(true);
  });

  it("gives a night after midnight in summer its date here, not the one in UTC", () => {
    const late = [game("g5", "2026-07-03T23:30:00Z", [P("Sam", 20, 30)])];
    expect(cells(lines(buildMyDataCsv({ games: late, keys: ["sam"], payments: [] }))[1])[0]).toBe("2026-07-04");
  });

  it("returns just the header when the account has no games", () => {
    const out = lines(buildMyDataCsv({ games, keys: ["nobody"], payments: [] }));
    expect(out).toEqual([MY_DATA_HEADERS.join(",")]);
  });
});
