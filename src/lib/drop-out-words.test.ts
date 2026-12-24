import { describe, expect, it } from "vitest";
import {
  gapFilledAlert,
  groupMessage,
  hostAlert,
  hostsWillBeTold,
  isNight,
  maybeAlert,
  nightName,
  shortBox,
  type Leaver,
  type Maybes,
  type NightNow,
} from "./drop-out-words";

// Friday 29 January 2027, four needed, looked at from the Monday before.
const night = (over: Partial<NightNow> = {}): NightNow => ({
  date: "2027-01-29",
  startTime: "19:30:00",
  today: "2027-01-25",
  inCount: 3,
  quorum: 4,
  ...over,
});
const maybes = (over: Partial<Maybes> = {}): Maybes => ({ asked: [], already: [], later: [], noAlerts: [], notAsked: [], ...over });
const ben: Leaver = { name: "Ben", now: "no" };
const kai: Leaver = { name: "Kai", now: "no" };
const alert = (
  left: Leaver[],
  said: Partial<Maybes> | null,
  over: Partial<NightNow> = {},
  more: { others?: boolean; another?: boolean; now?: Date } = {},
) => hostAlert(night(over), left, { maybes: said && maybes(said), others: false, another: false, now: new Date("2027-01-25T18:43:00Z"), ...more });

describe("nightName", () => {
  it.each([
    ["2027-01-29", "tonight"],
    ["2027-01-28", "tomorrow"],
    ["2027-01-27", "Friday"],
    ["2027-01-23", "Friday"],
    ["2027-01-22", "Fri 29 Jan"],
    ["2026-12-31", "Fri 29 Jan"],
  ])("on %s it's %s", (today, name) => {
    expect(nightName("2027-01-29", today)).toBe(name);
  });

  it("isn't thrown by the clocks changing", () => {
    expect(nightName("2027-03-28", "2027-03-27")).toBe("tomorrow");
    expect(nightName("2027-03-29", "2027-03-28")).toBe("tomorrow");
  });
});

describe("isNight", () => {
  it("is 10pm to 8am by the UK clock, winter and summer", () => {
    const at = (iso: string) => isNight(new Date(iso));
    expect(["2027-01-25T21:59:00Z", "2027-01-25T22:00:00Z", "2027-01-26T00:05:00Z", "2027-01-26T07:59:00Z", "2027-01-26T08:00:00Z"].map(at)).toEqual([false, true, true, true, false]);
    expect(["2027-07-01T20:59:00Z", "2027-07-01T21:00:00Z", "2027-07-02T06:59:00Z", "2027-07-02T07:00:00Z"].map(at)).toEqual([false, true, true, false]);
  });
});

describe("hostAlert", () => {
  it("says who, how many are left, and who's been asked", () => {
    expect(alert([ben], { asked: ["Liam", "Jake"] })).toEqual({
      title: "Ben's pulled out of Friday",
      body: "3 left and you need 4. Liam and Jake said maybe, and they've been asked.",
    });
    expect(alert([ben], { asked: ["Liam"] }).body).toBe("3 left and you need 4. Liam said maybe, and has been asked.");
  });

  it("says it's still on when there are enough", () => {
    expect(alert([ben], { asked: ["Liam", "Jake"] }, { inCount: 5 }).body).toBe(
      "5 still in, so it's on. Liam and Jake said maybe, and they've been asked.",
    );
    expect(alert([ben], {}, { inCount: 4 }).body).toBe("4 still in, so it's on.");
    expect(alert([ben], { noAlerts: ["Jake"] }, { inCount: 4 }).body).toBe(
      "4 still in, so it's on. Jake said maybe, but hasn't got alerts on.",
    );
  });

  it("points at the group when nobody could be asked", () => {
    expect(alert([ben], {}).body).toBe("3 left and you need 4. Nobody said maybe. Tap to ask the group.");
    expect(alert([ben], { noAlerts: ["Liam", "Jake"] }).body).toBe(
      "3 left and you need 4. Liam and Jake said maybe, but haven't got alerts on. Tap to ask the group.",
    );
    expect(alert([ben], { notAsked: ["Liam"] }).body).toBe("3 left and you need 4. Liam said maybe. Tap to ask the group.");
    expect(alert([ben], {}, { inCount: 0 }).body).toBe("Nobody's left, and you need 4. Nobody said maybe. Tap to ask the group.");
  });

  it("names anyone it couldn't reach", () => {
    expect(alert([ben], { asked: ["Liam"], noAlerts: ["Jake"] }).body).toBe(
      "3 left and you need 4. Liam's been asked. Jake said maybe too, but hasn't got alerts on.",
    );
    const six = ["Ann", "Bob", "Cat", "Dan", "Eve", "Fay"];
    expect(alert([ben], { noAlerts: six }).body).toContain("Ann, Bob, Cat, Dan, Eve and Fay said maybe, but");
    expect(alert([ben], { noAlerts: [...six, "Gus"] }).body).toContain("Eve, Fay and 1 other said maybe, but");
    expect(alert([ben], { asked: six }).body).toContain("Ann, Bob, Cat and 3 others said maybe, and they've been asked.");
  });

  it("doesn't call someone who's now a maybe pulled out", () => {
    const now: Leaver = { name: "Ben", now: "maybe" };
    expect(alert([now], { asked: ["Liam", "Jake"] }, {}, { others: true })).toEqual({
      title: "Ben's now a maybe for Friday",
      body: "3 left and you need 4. Liam and Jake said maybe too, and they've been asked.",
    });
    expect(alert([now], {}, {}, { others: true }).body).toBe("3 left and you need 4. Nobody else said maybe. Tap to ask the group.");
    expect(alert([now, { name: "Kai", now: "maybe" }], {}, { inCount: 5 }, { others: true }).title).toBe("Ben and Kai are now maybes for Friday");
  });

  it("says when someone's just taken their answer away", () => {
    expect(alert([{ name: "Ben", now: null }], {}).title).toBe("Ben's no longer in for Friday");
    expect(alert([{ name: "Ben", now: null }, { name: "Kai", now: null }], {}).title).toBe("Ben and Kai are no longer in for Friday");
  });

  it("covers two at once with one alert", () => {
    expect(alert([ben, kai], { asked: ["Liam", "Jake"] }, { inCount: 2 })).toEqual({
      title: "Ben and Kai have pulled out of Friday",
      body: "2 left and you need 4. Liam and Jake said maybe, and they've been asked.",
    });
    expect(alert([ben, { name: "Kai", now: "maybe" }], { asked: ["Liam"] }, { inCount: 2 }, { others: true })).toEqual({
      title: "Ben and Kai have pulled out of Friday",
      body: "2 left and you need 4. Kai's now a maybe. Liam said maybe too, and has been asked.",
    });
  });

  it("says 'too' for another one later, and doesn't claim to have asked again", () => {
    expect(alert([kai], { already: ["Liam", "Jake"] }, { inCount: 2 }, { another: true })).toEqual({
      title: "Kai's pulled out of Friday too",
      body: "2 left and you need 4. Liam and Jake have already been asked.",
    });
    expect(alert([kai], { asked: ["Sam"], already: ["Liam"] }, { inCount: 2 }).body).toBe(
      "2 left and you need 4. Sam's been asked. Liam's already been asked.",
    );
  });

  it("leaves the asking until the morning late at night", () => {
    const now = new Date("2027-01-25T23:16:00Z");
    expect(alert([ben], { later: ["Liam", "Jake"] }, {}, { now }).body).toBe(
      "3 left and you need 4. Liam and Jake said maybe. They'll be asked in the morning.",
    );
    expect(alert([ben], { later: ["Liam"], noAlerts: ["Jake"] }, {}, { now }).body).toBe(
      "3 left and you need 4. Liam said maybe. They'll be asked in the morning. Jake said maybe too, but hasn't got alerts on.",
    );
  });

  it("says 'soon' when it's already the morning, and 'Poker tonight' is about to ask them", () => {
    const now = new Date("2027-01-29T08:01:00Z");
    expect(alert([ben], { later: ["Liam"] }, { today: "2027-01-29" }, { now }).body).toBe(
      "3 left and you need 4. It starts at 7:30pm. Liam said maybe. They'll be asked soon.",
    );
  });

  it("gives the start time on the day, and stops talking about maybes once it's started", () => {
    const today = { today: "2027-01-29" };
    expect(alert([ben], { asked: ["Liam", "Jake"] }, today)).toEqual({
      title: "Ben's pulled out of tonight",
      body: "3 left and you need 4. It starts at 7:30pm. Liam and Jake said maybe, and they've been asked.",
    });
    expect(alert([ben], null, today).body).toBe("3 left and you need 4.");
    expect(alert([ben], null, { ...today, inCount: 5 }).body).toBe("5 still in, so it's on.");
  });

  it("spells it out for names ending in s", () => {
    expect(alert([{ name: "James", now: "no" }], { asked: ["Ross"], noAlerts: ["Jake"] })).toEqual({
      title: "James has pulled out of Friday",
      body: "3 left and you need 4. Ross has been asked. Jake said maybe too, but hasn't got alerts on.",
    });
    expect(alert([{ name: "James", now: "maybe" }], {}, {}, { others: true }).title).toBe("James is now a maybe for Friday");
  });
});

describe("gapFilledAlert", () => {
  it("says who's in and that it's on", () => {
    expect(gapFilledAlert(night({ inCount: 4 }), ["Liam"])).toEqual({ title: "Liam's in for Friday", body: "You're back to 4, so it's on." });
    expect(gapFilledAlert(night({ inCount: 5 }), ["Liam", "Jake"])).toEqual({
      title: "Liam and Jake are in for Friday",
      body: "You're up to 5, so it's on.",
    });
  });
});

describe("maybeAlert", () => {
  it("asks, and gives the date once", () => {
    expect(maybeAlert(night())).toEqual({
      title: "Can you make poker on Friday?",
      body: "You said maybe, and we're now one short. Fri 29 Jan at 7:30pm, 3 in so far.",
    });
    expect(maybeAlert(night({ inCount: 5 })).body).toBe("You said maybe, and someone's dropped out. Fri 29 Jan at 7:30pm, 5 in so far.");
    expect(maybeAlert(night({ today: "2027-01-28" })).title).toBe("Can you make poker tomorrow?");
    expect(maybeAlert(night({ today: "2027-01-18", inCount: 2 }))).toEqual({
      title: "Can you make poker on Fri 29 Jan?",
      body: "You said maybe, and we're now two short. 7:30pm start, 2 in so far.",
    });
  });

  it("asks about tonight on the day", () => {
    expect(maybeAlert(night({ today: "2027-01-29" }))).toEqual({
      title: "Can you make poker tonight?",
      body: "You said maybe, and we're now one short. 7:30pm start, 3 in so far.",
    });
    expect(maybeAlert(night({ today: "2027-01-29", inCount: 0 })).body).toBe(
      "You said maybe, and we're now four short. 7:30pm start, nobody in so far.",
    );
  });
});

describe("groupMessage", () => {
  it("says how short it is and links to the night", () => {
    const link = "https://example.test/games/poll?date=2027-01-29";
    expect(groupMessage(night(), link)).toBe(
      `🃏 We're one short for poker on Friday (29 Jan, 7:30pm). Can anyone make it?\n👉 ${link}`,
    );
    expect(groupMessage(night({ today: "2027-01-29", inCount: 2 }), link)).toContain("We're two short for poker tonight (7:30pm).");
    expect(groupMessage(night({ today: "2027-01-28" }), link)).toContain("poker tomorrow (29 Jan, 7:30pm).");
    expect(groupMessage(night({ today: "2027-01-18" }), link)).toContain("poker on Fri 29 Jan (7:30pm).");
  });
});

describe("hostsWillBeTold", () => {
  it("names the hosts, or says nothing", () => {
    expect(hostsWillBeTold(["Toby"])).toBe("Toby will be told.");
    expect(hostsWillBeTold(["Toby", "Sam"])).toBe("Toby and Sam will be told.");
    expect(hostsWillBeTold([])).toBeNull();
  });
});

describe("shortBox", () => {
  const names: Record<string, string> = { b: "Ben", k: "Kai", l: "Liam", j: "Jake" };
  const nameOf = (id: string) => names[id];
  const now = new Date("2027-01-25T20:00:00Z");
  const left = (userId: string, at: string) => ({ userId, name: names[userId] ?? "Old name", at });
  const none = { left: [], asked: {}, later: [], noAlerts: [] };

  it("says who pulled out and when, and who's been asked", () => {
    const asked = { l: "2027-01-25T18:44:05Z", j: "2027-01-25T18:44:06Z" };
    expect(shortBox({ ...none, left: [left("b", "2027-01-25T18:42:10Z")], asked }, { yes: [], maybe: ["l", "j"] }, nameOf, now)).toEqual({
      text: "Ben pulled out at 6:42pm. Liam and Jake said maybe, and they've been asked.",
      notes: { l: "asked 6:44pm", j: "asked 6:44pm" },
    });
  });

  it("uses the UK clock, then the day, then the date", () => {
    const box = (at: string, then: string) =>
      shortBox({ ...none, left: [left("b", at)] }, { yes: [], maybe: [] }, nameOf, new Date(then)).text;
    expect(box("2027-06-14T17:42:00Z", "2027-06-14T19:00:00Z")).toBe("Ben pulled out at 6:42pm. Nobody said maybe.");
    expect(box("2027-01-24T23:59:00Z", "2027-01-25T00:05:00Z")).toBe("Ben pulled out on Sunday. Nobody said maybe.");
    expect(box("2027-01-05T12:00:00Z", "2027-01-25T12:00:00Z")).toBe("Ben pulled out on 5 Jan. Nobody said maybe.");
  });

  it("puts several people in one sentence", () => {
    const two = [left("b", "2027-01-25T18:42:00Z"), left("k", "2027-01-25T19:05:00Z")];
    expect(shortBox({ ...none, left: two }, { yes: [], maybe: [] }, nameOf, now).text).toBe(
      "Ben pulled out at 6:42pm and Kai at 7:05pm. Nobody said maybe.",
    );
    expect(shortBox({ ...none, left: two }, { yes: [], maybe: ["k", "l"] }, nameOf, now)).toEqual({
      text: "Ben pulled out at 6:42pm and Kai changed to maybe at 7:05pm. Liam said maybe too.",
      notes: {},
    });
  });

  it("says when only once for people who went at the same time", () => {
    const at = { b: "2027-01-26T09:00:00Z", k: "2027-01-26T21:30:00Z", l: "2027-01-28T18:42:10Z", j: "2027-01-28T18:42:50Z" };
    const text = (ids: (keyof typeof at)[], maybe: string[] = []) =>
      shortBox({ ...none, left: ids.map((id) => left(id, at[id])) }, { yes: [], maybe }, nameOf, new Date("2027-01-28T19:00:00Z")).text;
    expect(text(["b", "k"])).toBe("Ben and Kai pulled out on Tuesday. Nobody said maybe.");
    expect(text(["b", "k", "l", "j"])).toBe("Ben and Kai pulled out on Tuesday and Liam and Jake at 6:42pm. Nobody said maybe.");
    expect(text(["b", "k"], ["k"])).toBe("Ben pulled out on Tuesday and Kai changed to maybe on Tuesday. Nobody else said maybe.");
  });

  it("goes by what's on screen now: someone back in has gone from it", () => {
    const box = shortBox({ ...none, left: [left("b", "2027-01-25T18:42:00Z")] }, { yes: ["b"], maybe: ["l"] }, nameOf, now);
    expect(box.text).toBe("Liam said maybe.");
  });

  it("says who's waiting until the morning and who can't be asked", () => {
    expect(
      shortBox({ ...none, left: [left("b", "2027-01-25T22:42:00Z")], later: ["l"], noAlerts: ["j"] }, { yes: [], maybe: ["l", "j"] }, nameOf, new Date("2027-01-25T22:50:00Z")),
    ).toEqual({
      text: "Ben pulled out at 10:42pm. Liam said maybe. They'll be asked in the morning. Jake said maybe too, but hasn't got alerts on.",
      notes: { j: "no alerts on" },
    });
  });

  it("still says who said maybe when the rest couldn't be read, and copes with an account that's gone", () => {
    expect(shortBox(null, { yes: [], maybe: ["l"] }, nameOf, now)).toEqual({ text: "Liam said maybe.", notes: {} });
    expect(shortBox({ ...none, left: [left("gone", "2027-01-25T18:42:00Z")] }, { yes: [], maybe: [] }, nameOf, now).text).toBe(
      "Old name pulled out at 6:42pm. Nobody said maybe.",
    );
  });
});
