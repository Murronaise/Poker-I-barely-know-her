import { AsyncLocalStorage } from "node:async_hooks";
import { afterEach, describe, expect, it, vi } from "vitest";

const saved = vi.hoisted(() => ({ b: {} as Record<string, unknown> }));
vi.mock("./settings-db", async () => {
  const { settingsFrom } = await import("./settings");
  const people = [{ id: "m1", display_name: "Marcus", role: "host" }, { id: "p1", display_name: "Priya", role: "cohost" }];
  return { loadGroupSettings: async (id: string) => (await new Promise((r) => setTimeout(r, 2)), id === "b" ? settingsFrom(saved.b, people) : settingsFrom({}, [{ id: "t", display_name: "Toby", role: "host" }])) };
});

import { evaluatePlayerAchievements } from "../achievements";
import { calendarNights } from "../calendar-nights";
import { formatMoney, typedNumber } from "../money";
import { activeProviders, buildPaymentLink } from "../payment-links";
import { playableWeekends } from "../playable-weekends";
import { loadGroupSettings } from "./settings-db";
import { spokenAmount } from "../blind-voice";
import { bankerHere, checkChange, foodPayerHere, readSettings, settingsHere, THE_USUAL, venueHere } from "./settings";
import { startGroup, withGroup } from "./now";

afterEach(() => void (saved.b = {}));

describe("what's kept", () => {
  it("a group that's chosen nothing plays like Toby's, but with its own host", async () => {
    expect(await loadGroupSettings("a")).toEqual(THE_USUAL);
    expect(await loadGroupSettings("b")).toEqual({ ...THE_USUAL, host: "Marcus", banker: "Marcus", foodPayer: "Marcus", venue: "Marcus's House" });
  });
  it("leaves out anything that doesn't make sense", () => {
    expect(readSettings({ currency: "toString", holidays: "mars", days: [9, "5"], weeks: "never", buyIn: -1, venue: "  ", smallBlind: 2, bigBlind: 1 })).toEqual({});
    expect(readSettings(null)).toEqual({});
    expect(readSettings({ currency: "EUR", days: [5, 2, 5], buyIn: 12.5, smallBlind: 0.1, bigBlind: 0.2 })).toEqual({ currency: "EUR", days: [2, 5], buyIn: 12.5, smallBlind: 0.1, bigBlind: 0.2 });
  });
  it("someone else can hold the money, and someone who's left can't", async () => {
    saved.b = { banker: "p1", foodPayer: "gone" };
    await withGroup("b", async () => expect([bankerHere(), foodPayerHere(), venueHere()]).toEqual(["Priya", "Priya", "Marcus's House"]));
  });
});

describe("whose they are", () => {
  it("two at once never mix", async () => {
    saved.b = { currency: "EUR" };
    const work = async () => {
      const seen = [formatMoney(5)];
      for (let i = 0; i < 5; i++) (await new Promise((r) => setTimeout(r, 1)), seen.push(formatMoney(5)));
      return [...new Set(seen)];
    };
    expect(await Promise.all([withGroup("b", work), withGroup("a", work), withGroup("b", work)])).toEqual([["\u20ac5.00"], ["\u00a35.00"], ["\u20ac5.00"]]);
    expect(formatMoney(5)).toBe("\u00a35.00");
  });
  it("lasts for the rest of an action once it's known who's asking", async () => {
    saved.b = { currency: "USD" };
    const whoIsIt = async () => {
      const now = startGroup();
      now.settings = await loadGroupSettings("b");
    };
    await new AsyncLocalStorage().run({}, async () => {
      await (async () => whoIsIt())();
      expect(formatMoney(5)).toBe("$5.00");
    });
  });
});

describe("another kind of money", () => {
  const inB = (settings: Record<string, unknown>, work: () => void) => ((saved.b = settings), withGroup("b", async () => work()));
  it("has its own sign, words and payment links", () =>
    inB({ currency: "EUR" }, () => {
      expect(formatMoney(-1250.5)).toBe("\u2212\u20ac1,250.50");
      expect([spokenAmount("\u20ac1"), spokenAmount("\u20ac2.50"), spokenAmount("\u20ac0.20")]).toEqual(["1 euro", "2 euros 50", "20 cents"]);
      expect(buildPaymentLink("paypal", "sam", 1250)).toBe("https://paypal.me/sam/12.50EUR");
      // Monzo only takes pounds.
      expect(buildPaymentLink("monzo", "sam", 1250)).toBeNull();
      expect(activeProviders({ monzo: "sam", paypal: "sam" })).toEqual(["paypal"]);
      const badges = evaluatePlayerAchievements("Marcus", []);
      expect(badges.some((a) => a.description.includes("\u20ac50"))).toBe(true);
      expect(badges.some((a) => a.description.includes("\u00a3"))).toBe(false);
    }));
  it("can be typed with its sign", () => {
    expect(["\u20ac12,50", "$1,250", "R20", "\u20b9 5", "\u00a320", "x20"].map(typedNumber)).toEqual([12.5, 1250, 20, 5, 20, NaN]);
  });
});

describe("another group's nights", () => {
  it("are on its own days", () => {
    const on = (days: number[]) => new Set(calendarNights(2027, new Map(), days).map((n) => n.label));
    expect(on([2, 4])).toEqual(new Set(["Tuesday", "Thursday"]));
    expect(on(settingsHere().days)).toEqual(new Set(["Friday", "Saturday"]));
  });
  it("can be every week, each night once", () => {
    const options = calendarNights(2027, new Map(), [2, 5]).map((n) => ({ ...n, id: n.game_date }) as never);
    const weeks = playableWeekends(options, new Date(2027, 0, 6), 4, { weeks: "every", days: [2, 5] });
    expect(weeks.map((w) => w.nights.map((n) => n.game_date))).toEqual([["2027-01-08"], ["2027-01-12", "2027-01-15"], ["2027-01-19", "2027-01-22"], ["2027-01-26", "2027-01-29"]]);
    expect(weeks.every((w) => w.position === null)).toBe(true);
  });
});

describe("a change", () => {
  it("keeps only what it knows", () => {
    expect(checkChange({ name: "  The   Barn ", venue: " Barn ", days: [6, 4], open: true, role: "host", created_by: "me" })).toEqual({ change: { name: "The Barn", venue: "Barn", days: [4, 6], open: true } });
    expect(checkChange(null)).toEqual({ change: {} });
  });
  it("says what's wrong instead of leaving it out", () => {
    for (const bad of [{ venue: " " }, { currency: "XXX" }, { days: [] }, { buyIn: 0 }, { buyIn: 1001 }, { buyIn: null }, { smallBlind: 1 }, { smallBlind: 2, bigBlind: 1 }, { smallBlind: 0, bigBlind: 1 }, { name: "" }, { name: "x".repeat(41) }, { open: "yes" }, { banker: 7 }]) {
      expect(checkChange(bad), JSON.stringify(bad)).toHaveProperty("wrong");
    }
  });
});
