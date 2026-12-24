import { symbolHere } from "@/lib/groups/settings";
import { formatMoney } from "@/lib/money";
import type { GameEvent, PlayerState } from "./types";

// Fixing mistakes from the event log. Nothing is deleted from history: a
// correction changes the players and appends an "undo" event that points at
// the original through `reverts`. With `delta` the original amount was
// changed by that much; without it the original was reversed outright.
// Everything here is pure; LiveGameBoard applies the plan.

export type CorrectionKind = "remove" | "amount" | "unbust" | "unhand";

export type EventState = "active" | "removed" | "adjusted";

const MONEY_TYPES: GameEvent["type"][] = ["rebuy", "buyin", "join"];

const round2 = (n: number) => Number(n.toFixed(2));

/** The corrections that make sense for this kind of event. */
export function actionsFor(ev: GameEvent): CorrectionKind[] {
  if (MONEY_TYPES.includes(ev.type)) return ["remove", "amount"];
  if (ev.type === "bust") return ["unbust"];
  if (ev.type === "hand") return ["unhand"];
  return [];
}

/** Why an event can't be corrected at all, when `actionsFor` is empty. */
export function noActionsReason(ev: GameEvent): string {
  switch (ev.type) {
    case "level":
      return "Blind levels can't be reversed from the log, because the clock has already moved on. Use the gear on the timer to set the blinds you want.";
    case "start":
      return "The start of the night can't be changed.";
    case "seats":
      return "A seat draw can't be undone. Draw again from the Seats button instead.";
    case "undo":
      return "This records a correction, so it can't be changed itself. The event it corrected is still in the log.";
    default:
      return "Nothing to correct here.";
  }
}

const correctionsOf = (ev: GameEvent, events: GameEvent[]) =>
  events.filter((e) => e.type === "undo" && e.reverts === ev.id);

export function eventState(ev: GameEvent, events: GameEvent[]): EventState {
  const fixes = correctionsOf(ev, events);
  if (fixes.some((e) => e.delta === undefined)) return "removed";
  return fixes.length > 0 ? "adjusted" : "active";
}

/** The amount an event counts for now, after any "change amount" fixes. */
export function effectiveAmount(ev: GameEvent, events: GameEvent[]): number {
  const deltas = correctionsOf(ev, events).reduce((sum, e) => sum + (e.delta ?? 0), 0);
  return round2((ev.amount ?? 0) + deltas);
}

/** The id of the player's latest bust that hasn't been undone, if any. */
export function latestOpenBust(name: string, events: GameEvent[]): GameEvent | null {
  let best: GameEvent | null = null;
  for (const e of events) {
    if (e.type === "bust" && e.player === name && eventState(e, events) === "active") {
      if (!best || e.id > best.id) best = e;
    }
  }
  return best;
}

/**
 * The reason this event can't be corrected right now (already corrected, or
 * later events depend on it), or null when it can.
 */
export function blockedReason(
  ev: GameEvent,
  events: GameEvent[],
  players: PlayerState[],
): string | null {
  if (actionsFor(ev).length === 0) return noActionsReason(ev);
  if (eventState(ev, events) === "removed") {
    return ev.type === "bust" ? "This bust has already been undone." : "This has already been removed.";
  }
  const player = players.find((p) => p.name === ev.player);
  if (!player) return "That player is no longer on the table.";
  if (ev.type === "hand") return null;

  if (ev.type === "bust") {
    if (player.cashOut === null) return `${player.name} is already back at the table.`;
    if (player.cashOut !== 0) {
      return `${player.name}'s cash-out was changed to ${formatMoney(player.cashOut)} after the bust. Edit it in the table instead.`;
    }
    return null;
  }
  // Buy-in money. Once someone has cashed out, their net is settled against
  // this buy-in, so changing it would quietly corrupt their result.
  if (player.cashOut !== null) {
    return `${player.name} has already cashed out (${formatMoney(player.cashOut)}). Undo their cash-out first, fix the buy-in, then cash them out again.`;
  }
  return null;
}

export type CorrectionPlan =
  | {
      ok: true;
      player: string;
      /** New field values for the player. */
      patch: { buyIn?: number; cashOut?: null };
      /** The "undo" event to append (id and time are added by the board). */
      event: Pick<GameEvent, "type" | "player" | "amount" | "reverts" | "delta" | "label">;
      summary: string;
    }
  | { ok: false; reason: string };

const noun = (type: GameEvent["type"]) =>
  type === "rebuy" ? "rebuy" : type === "join" ? "buy-in on joining" : "buy-in";

export function planCorrection(
  ev: GameEvent,
  kind: CorrectionKind,
  events: GameEvent[],
  players: PlayerState[],
  newAmount?: number,
): CorrectionPlan {
  const blocked = blockedReason(ev, events, players);
  if (blocked) return { ok: false, reason: blocked };
  if (!actionsFor(ev).includes(kind)) return { ok: false, reason: noActionsReason(ev) };
  const player = players.find((p) => p.name === ev.player)!;
  const name = player.name;

  if (kind === "unbust") {
    return {
      ok: true,
      player: name,
      patch: { cashOut: null },
      event: { type: "undo", player: name, reverts: ev.id, label: `${name} bust undone` },
      summary: `${name} is back in`,
    };
  }
  if (kind === "unhand") {
    return {
      ok: true,
      player: name,
      patch: {},
      event: { type: "undo", player: name, reverts: ev.id, label: `${name}'s Hand of the Night taken back` },
      summary: "Hand of the Night taken back",
    };
  }

  const eff = effectiveAmount(ev, events);
  if (kind === "remove") {
    const next = round2(player.buyIn - eff);
    if (next < 0) {
      return {
        ok: false,
        reason: `Removing ${formatMoney(eff)} would leave ${name}'s buy-in below ${symbolHere()}0. Their buy-in was edited by hand since. Fix it in the table.`,
      };
    }
    return {
      ok: true,
      player: name,
      patch: { buyIn: next },
      event: {
        type: "undo",
        player: name,
        amount: -eff,
        reverts: ev.id,
        label: `Removed ${name}'s ${noun(ev.type)} of ${formatMoney(eff)} (now ${formatMoney(next)} in)`,
      },
      summary: `Removed ${formatMoney(eff)} from ${name}`,
    };
  }

  // kind === "amount"
  if (newAmount === undefined || !Number.isFinite(newAmount)) {
    return { ok: false, reason: "Enter the correct amount." };
  }
  const target = round2(newAmount);
  if (ev.type === "rebuy" && target <= 0) return { ok: false, reason: `A rebuy has to be more than ${symbolHere()}0. Use Remove instead.` };
  if (ev.type === "join" && target < 0) return { ok: false, reason: `Enter ${symbolHere()}0 or more.` };
  if (ev.type === "buyin" && target === 0) return { ok: false, reason: "Use Remove to take this out." };
  const delta = round2(target - eff);
  if (delta === 0) return { ok: false, reason: `That's already ${formatMoney(eff)}.` };
  const next = round2(player.buyIn + delta);
  if (next < 0) {
    return { ok: false, reason: `That would leave ${name}'s buy-in below ${symbolHere()}0.` };
  }
  return {
    ok: true,
    player: name,
    patch: { buyIn: next },
    event: {
      type: "undo",
      player: name,
      amount: delta,
      reverts: ev.id,
      delta,
      label: `Changed ${name}'s ${noun(ev.type)} from ${formatMoney(eff)} to ${formatMoney(target)} (now ${formatMoney(next)} in)`,
    },
    summary: `${name}'s ${noun(ev.type)} is now ${formatMoney(target)}`,
  };
}
