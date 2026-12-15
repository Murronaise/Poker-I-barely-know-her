import { describe, expect, it } from "vitest";
import type { GameEventRow } from "./game-events-db";
import { computeStackTimeline } from "./stack-timeline";

const START = "2026-12-13T20:00:00.000Z";
let nextId = 1;
const at = (m: number) => new Date(new Date(START).getTime() + m * 60_000).toISOString();
const row = (over: Partial<GameEventRow> = {}): GameEventRow => ({
  id: over.id ?? nextId++,
  event_type: "buyin",
  player_name: "Kai",
  amount_pence: 2500,
  reverts_event_id: null,
  delta_pence: null,
  label: "",
  occurred_at: START,
  ...over,
});
const start = () => row({ event_type: "start", player_name: null, amount_pence: null });
const cash = (entries: Record<string, number>) => new Map(Object.entries(entries));

describe("computeStackTimeline", () => {
  it("returns null with no log", () => {
    expect(computeStackTimeline([], cash({}))).toBeNull();
  });

  it("returns null when everyone just bought in once (nothing to show)", () => {
    const rows = [start(), row(), row({ player_name: "Toby" })];
    expect(computeStackTimeline(rows, cash({ kai: 3000, toby: 2000 }))).toBeNull();
  });

  it("builds step lines: rebuy adds, bust drops to zero, end jumps to cash-out", () => {
    const rows = [
      start(),
      row({ player_name: "Kai" }),
      row({ player_name: "Toby" }),
      row({ event_type: "rebuy", player_name: "Kai", amount_pence: 2500, occurred_at: at(30) }),
      row({ event_type: "bust", player_name: "Toby", amount_pence: 0, occurred_at: at(60) }),
    ];
    const t = computeStackTimeline(rows, cash({ kai: 8000, toby: 0 }))!;
    const kai = t.series.find((s) => s.name === "Kai")!;
    const toby = t.series.find((s) => s.name === "Toby")!;
    expect(kai.points.map((p) => p.value)).toEqual([25, 25, 50, 50, 80]);
    expect(kai.net).toBe(30);
    expect(kai.bustedAtMinutes).toBeNull();
    expect(toby.points.map((p) => p.value)).toEqual([25, 25, 0, 0, 0]);
    expect(toby.bustedAtMinutes).toBe(60);
    expect(toby.net).toBe(-25);
    expect(t.series[0].name).toBe("Kai"); // biggest net first
    expect(t.endMinutes).toBeGreaterThan(60);
  });

  it("ignores a bust that was undone, and applies a rebuy removed by a correction", () => {
    const rows = [
      start(),
      row({ id: 100, player_name: "Kai" }),
      row({ id: 101, player_name: "Toby" }),
      row({ id: 102, event_type: "bust", player_name: "Toby", amount_pence: 0, occurred_at: at(10) }),
      row({ id: 103, event_type: "undo", player_name: "Toby", amount_pence: null, reverts_event_id: 102, occurred_at: at(11) }),
      row({ id: 104, event_type: "rebuy", player_name: "Kai", amount_pence: 2500, occurred_at: at(20) }),
      row({ id: 105, event_type: "undo", player_name: "Kai", amount_pence: -2500, reverts_event_id: 104, occurred_at: at(21) }),
    ];
    const t = computeStackTimeline(rows, cash({ kai: 2500, toby: 2500 }))!;
    const toby = t.series.find((s) => s.name === "Toby")!;
    const kai = t.series.find((s) => s.name === "Kai")!;
    expect(toby.bustedAtMinutes).toBeNull();
    expect(toby.points.every((p) => p.value === 25)).toBe(true);
    expect(kai.points[kai.points.length - 1].value).toBe(25);
    expect(kai.net).toBe(0);
  });

  it("lets a busted player come back in with a rebuy", () => {
    const rows = [
      start(),
      row({ player_name: "Kai" }),
      row({ player_name: "Toby" }),
      row({ event_type: "bust", player_name: "Kai", amount_pence: 0, occurred_at: at(20) }),
      row({ event_type: "rebuy", player_name: "Kai", amount_pence: 2500, occurred_at: at(25) }),
    ];
    const t = computeStackTimeline(rows, cash({ kai: 0, toby: 5000 }))!;
    const kai = t.series.find((s) => s.name === "Kai")!;
    expect(kai.bustedAtMinutes).toBeNull();
    expect(kai.points.map((p) => p.value)).toEqual([25, 25, 0, 0, 25, 25, 0]);
  });
});
