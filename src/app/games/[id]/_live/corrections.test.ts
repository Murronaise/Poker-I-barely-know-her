import { describe, expect, it } from "vitest";
import {
  actionsFor,
  blockedReason,
  effectiveAmount,
  eventState,
  latestOpenBust,
  planCorrection,
} from "./corrections";
import type { GameEvent, PlayerState } from "./types";

let nextId = 1;
const ev = (e: Partial<GameEvent> & Pick<GameEvent, "type">): GameEvent => ({
  id: nextId++,
  label: "",
  ts: new Date(0),
  ...e,
});
const player = (over: Partial<PlayerState> = {}): PlayerState => ({
  name: "Ann",
  buyIn: 25,
  foodSpend: 0,
  cashOut: null,
  ...over,
});

describe("actionsFor", () => {
  it("maps event types", () => {
    expect(actionsFor(ev({ type: "rebuy" }))).toEqual(["remove", "amount"]);
    expect(actionsFor(ev({ type: "join" }))).toEqual(["remove", "amount"]);
    expect(actionsFor(ev({ type: "buyin" }))).toEqual(["remove", "amount"]);
    expect(actionsFor(ev({ type: "bust" }))).toEqual(["unbust"]);
    expect(actionsFor(ev({ type: "level" }))).toEqual([]);
    expect(actionsFor(ev({ type: "start" }))).toEqual([]);
    expect(actionsFor(ev({ type: "undo" }))).toEqual([]);
  });
});

describe("remove a rebuy", () => {
  it("reduces buy-in and records a full reversal", () => {
    const rebuy = ev({ type: "rebuy", player: "Ann", amount: 25 });
    const plan = planCorrection(rebuy, "remove", [rebuy], [player({ buyIn: 50 })]);
    expect(plan.ok).toBe(true);
    if (!plan.ok) return;
    expect(plan.patch).toEqual({ buyIn: 25 });
    expect(plan.event.reverts).toBe(rebuy.id);
    expect(plan.event.delta).toBeUndefined();
    expect(plan.event.amount).toBe(-25);
  });

  it("applying the plan then re-checking marks the event removed and blocks a second removal", () => {
    const rebuy = ev({ type: "rebuy", player: "Ann", amount: 25 });
    const plan = planCorrection(rebuy, "remove", [rebuy], [player({ buyIn: 50 })]);
    if (!plan.ok) throw new Error("expected ok");
    const undo = ev({ ...plan.event });
    const events = [rebuy, undo];
    expect(eventState(rebuy, events)).toBe("removed");
    const again = planCorrection(rebuy, "remove", events, [player({ buyIn: 25 })]);
    expect(again.ok).toBe(false);
  });

  it("refuses to take buy-in below zero", () => {
    const rebuy = ev({ type: "rebuy", player: "Ann", amount: 25 });
    const plan = planCorrection(rebuy, "remove", [rebuy], [player({ buyIn: 10 })]);
    expect(plan.ok).toBe(false);
  });

  it("handles float amounts without drift", () => {
    const rebuy = ev({ type: "rebuy", player: "Ann", amount: 0.1 });
    const plan = planCorrection(rebuy, "remove", [rebuy], [player({ buyIn: 25.2 })]);
    expect(plan.ok && plan.patch.buyIn).toBe(25.1);
  });
});

describe("change an amount", () => {
  it("applies the delta and records it", () => {
    const rebuy = ev({ type: "rebuy", player: "Ann", amount: 25 });
    const plan = planCorrection(rebuy, "amount", [rebuy], [player({ buyIn: 50 })], 10);
    expect(plan.ok).toBe(true);
    if (!plan.ok) return;
    expect(plan.patch.buyIn).toBe(35);
    expect(plan.event.delta).toBe(-15);
    const events = [rebuy, ev({ ...plan.event })];
    expect(eventState(rebuy, events)).toBe("adjusted");
    expect(effectiveAmount(rebuy, events)).toBe(10);
  });

  it("a second change and a later removal stay consistent (buy-in total)", () => {
    const rebuy = ev({ type: "rebuy", player: "Ann", amount: 25 });
    let events: GameEvent[] = [rebuy];
    let p = player({ buyIn: 50 });
    const step = (kind: "amount" | "remove", amt?: number) => {
      const plan = planCorrection(rebuy, kind, events, [p], amt);
      if (!plan.ok) throw new Error(plan.reason);
      p = { ...p, ...plan.patch } as PlayerState;
      events = [...events, ev({ ...plan.event })];
    };
    step("amount", 10); // 35
    step("amount", 40); // 65
    expect(p.buyIn).toBe(65);
    expect(effectiveAmount(rebuy, events)).toBe(40);
    step("remove"); // back to original 25
    expect(p.buyIn).toBe(25);
    expect(eventState(rebuy, events)).toBe("removed");
  });

  it("rejects invalid amounts", () => {
    const rebuy = ev({ type: "rebuy", player: "Ann", amount: 25 });
    const pl = [player({ buyIn: 50 })];
    expect(planCorrection(rebuy, "amount", [rebuy], pl).ok).toBe(false);
    expect(planCorrection(rebuy, "amount", [rebuy], pl, NaN).ok).toBe(false);
    expect(planCorrection(rebuy, "amount", [rebuy], pl, 0).ok).toBe(false);
    expect(planCorrection(rebuy, "amount", [rebuy], pl, -5).ok).toBe(false);
    expect(planCorrection(rebuy, "amount", [rebuy], pl, 25).ok).toBe(false); // unchanged
    const buyin = ev({ type: "buyin", player: "Ann", amount: 25 });
    expect(planCorrection(buyin, "amount", [buyin], pl, 0).ok).toBe(false);
    const join = ev({ type: "join", player: "Ann", amount: 25 });
    expect(planCorrection(join, "amount", [join], pl, -1).ok).toBe(false);
    expect(planCorrection(join, "amount", [join], pl, 0).ok).toBe(true);
  });

  it("never lets buy-in go negative when hand-edited total is lower", () => {
    const join = ev({ type: "join", player: "Ann", amount: 25 });
    // Buy-in was hand-edited down to 5; lowering the join further would go below 0.
    const plan = planCorrection(join, "amount", [join], [player({ buyIn: 5 })], 0);
    expect(plan.ok).toBe(false);
  });
});

describe("un-bust", () => {
  const bust = ev({ type: "bust", player: "Ann" });
  it("puts the player back in", () => {
    const plan = planCorrection(bust, "unbust", [bust], [player({ cashOut: 0 })]);
    expect(plan.ok).toBe(true);
    if (plan.ok) expect(plan.patch).toEqual({ cashOut: null });
  });
  it("is blocked when already back, or cash-out was edited", () => {
    expect(blockedReason(bust, [bust], [player({ cashOut: null })])).toMatch(/back at the table/);
    expect(blockedReason(bust, [bust], [player({ cashOut: 12 })])).toMatch(/cash-out was changed/);
  });
  it("latestOpenBust ignores undone busts and picks the newest", () => {
    const b1 = ev({ type: "bust", player: "Ann" });
    const b2 = ev({ type: "bust", player: "Ann" });
    const undo = ev({ type: "undo", player: "Ann", reverts: b2.id });
    expect(latestOpenBust("Ann", [b1, b2])).toBe(b2);
    expect(latestOpenBust("Ann", [b1, b2, undo])).toBe(b1);
    expect(latestOpenBust("Bob", [b1, b2])).toBeNull();
  });
});

describe("blocked cases", () => {
  it("blocks buy-in changes after cash-out", () => {
    const rebuy = ev({ type: "rebuy", player: "Ann", amount: 25 });
    const pl = [player({ buyIn: 50, cashOut: 30 })];
    expect(planCorrection(rebuy, "remove", [rebuy], pl).ok).toBe(false);
    expect(planCorrection(rebuy, "amount", [rebuy], pl, 5).ok).toBe(false);
  });
  it("blocks missing player, uncorrectable events and wrong kind", () => {
    const rebuy = ev({ type: "rebuy", player: "Ghost", amount: 25 });
    expect(blockedReason(rebuy, [rebuy], [player()])).toMatch(/no longer on the table/);
    const level = ev({ type: "level" });
    expect(planCorrection(level, "remove", [level], [player()]).ok).toBe(false);
    const rb = ev({ type: "rebuy", player: "Ann", amount: 25 });
    expect(planCorrection(rb, "unbust", [rb], [player()]).ok).toBe(false);
  });
});
