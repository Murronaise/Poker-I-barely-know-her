import { describe, expect, it } from "vitest";
import { computeLedger } from "./ledger";
import type { HistoricalGame } from "./historical-games";
import { owedMessage, whoOwes } from "./who-owes";

const p = (name: string, net: number, food = 0) => ({ name, buyIn: 25, cashOut: 25 + net, food });
const game = (id: string, players: ReturnType<typeof p>[]) => ({ id, date: `date ${id}`, location: "Here", players }) as unknown as HistoricalGame;
// Newest first, as the app keeps them.
const games = [game("b", [p("Kai", -10), p("Harry", 10), p("Toby", 0)]), game("a", [p("Kai", 4), p("Harry", -25), p("Jake", -5), p("Toby", 26)])];

describe("whoOwes", () => {
  it("adds up each player's nights, biggest debt first", () => {
    expect(whoOwes(computeLedger(games, new Map()), new Map()).debtors.map((d) => [d.name, d.owesPence, d.dueBackPence])).toEqual([
      ["Harry", 1500, 1000],
      ["Kai", 600, 400],
      ["Jake", 500, 0],
    ]);
  });
  it("lists the nights oldest first and leaves out anyone who's square or owed", () => {
    const paid = new Map([["a", new Map([["harry", -2500], ["jake", -500]])]]);
    const list = whoOwes(computeLedger(games, paid), new Map()).debtors;
    expect(list.map((d) => d.name)).toEqual(["Kai"]);
    expect(list[0].nights.map((n) => [n.gameId, n.pence, n.lastOne])).toEqual([["a", 400, true], ["b", -1000, false]]);
  });
  it("puts a merged player's two names on one card, ticking each night under its own", () => {
    const { debtors, youOwePence } = whoOwes(computeLedger(games, new Map()), new Map([["jake", "Harry"]]));
    expect(debtors.map((d) => [d.name, d.owesPence])).toEqual([["Harry", 2000], ["Kai", 600]]);
    expect(debtors[0].nights.map((n) => [n.gameId, n.playedAs]).sort()).toEqual([["a", "Harry"], ["a", "Jake"], ["b", "Harry"]]);
    expect(youOwePence).toBe(0);
  });
  it("words the reminder for one night or several", () => {
    const [harry, , jake] = whoOwes(computeLedger(games, new Map()), new Map()).debtors;
    expect(owedMessage(jake, "£5.00", "x/account")).toBe("Hi Jake, you owe £5.00 for poker on date a. You can pay here: x/account");
    expect(owedMessage(harry, "£15.00", "x/account")).toBe("Hi Harry, you owe £15.00 for 2 poker nights. You can pay here: x/account");
  });
});
