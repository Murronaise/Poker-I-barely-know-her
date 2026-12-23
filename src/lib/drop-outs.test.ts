import { beforeEach, describe, expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";

vi.mock("@/lib/push", () => ({ sendPushToUsers: vi.fn() }));

import { sendPushToUsers } from "@/lib/push";
import { catchUpDropOuts, checkDropOuts, loadDropOuts } from "./drop-outs";

type Row = Record<string, unknown>;
type Response = "yes" | "maybe" | "no";
const NIGHT = "2027-01-29";
const MINUTE = 60_000;

/**
 * A pretend Monday to Friday, with four needed for Friday's locked-in game. The clock moves a minute
 * at a time, calling checkDropOuts when the database's timer would. Everyone has alerts on.
 */
function world(answers: Record<string, Response>, { hosts = ["Toby"], start = "2027-01-25T12:00:00Z" } = {}) {
  let clock = Date.parse(start);
  const iso = (ms = clock) => new Date(ms).toISOString();
  const tables: Record<string, Row[]> = {
    users: Object.keys(answers).map((name) => ({ user_id: name, player_name: name, is_admin: hosts.includes(name) })),
    poll_options: [{ id: "fri", game_date: NIGHT, start_time: "19:30:00" }],
    rsvps: Object.entries(answers).map(([user_id, response]) => ({ poll_option_id: "fri", user_id, response, updated_at: iso() })),
    push_sends: [{ kind: "game-confirmed", ref: NIGHT, sent_at: iso() }],
    push_tokens: [],
    web_push_subscriptions: Object.keys(answers).map((user_id) => ({ user_id })),
    notification_preferences: [],
    night_changes: [],
    app_settings: [],
  };
  const broken = { tables: new Set<string>(), phones: new Set<string>(), timer: false };

  const from = (table: string) => {
    const tests: ((r: Row) => boolean)[] = [];
    let act = (): Row[] | null => tables[table].filter((r) => tests.every((t) => t(r)));
    const q = {
      select: () => q,
      eq: (k: string, v: unknown) => (tests.push((r) => r[k] === v), q),
      in: (k: string, v: unknown[]) => (tests.push((r) => v.includes(r[k])), q),
      like: (k: string, v: string) => (tests.push((r) => String(r[k]).startsWith(v.slice(0, -1))), q),
      lte: (k: string, v: string) => (tests.push((r) => r[k] !== null && String(r[k]) <= v), q),
      order: (k: string) => {
        const before = act;
        act = () => before()!.sort((a, b) => (a[k]! < b[k]! ? -1 : 1));
        return q;
      },
      insert: (row: Row) => {
        act = () => (tables[table].some((r) => r.kind === row.kind && r.ref === row.ref) ? null : (tables[table].push({ ...row, sent_at: iso() }), []));
        return q;
      },
      update: (change: Row) => {
        act = () => tables[table].filter((r) => tests.every((t) => t(r))).map((r) => Object.assign(r, change));
        return q;
      },
      delete: () => {
        act = () => ((tables[table] = tables[table].filter((r) => !tests.every((t) => t(r)))), []);
        return q;
      },
      maybeSingle: async () => ({ data: act()?.[0] ?? null, error: null }),
      then: (ok: (v: unknown) => unknown) => {
        if (broken.tables.has(table)) return Promise.resolve({ data: null, error: { message: "no signal" } }).then(ok);
        const data = act();
        return Promise.resolve({ data: data?.map((r) => ({ ...r })) ?? null, error: data ? null : { code: "23505", message: "duplicate" } }).then(ok);
      },
    };
    return q;
  };
  const sb = { from } as unknown as SupabaseClient;

  const sent: { at: string; to: string; message: Parameters<typeof sendPushToUsers>[1] }[] = [];
  vi.mocked(sendPushToUsers).mockImplementation(async (to, message) => {
    const [name] = to as string[];
    if (broken.phones.has(name)) return { sent: 0, errors: ["push service down"] };
    if (!tables.web_push_subscriptions.some((s) => s.user_id === name)) return { sent: 0, errors: [] };
    sent.push({ at: iso().slice(11, 16), to: name, message });
    return { sent: 1, errors: [] };
  });

  const vote = (name: string, response: Response | null) => {
    const was = tables.rsvps.find((r) => r.user_id === name)?.response;
    tables.rsvps = tables.rsvps.filter((r) => r.user_id !== name);
    if (response) tables.rsvps.push({ poll_option_id: "fri", user_id: name, response, updated_at: iso() });
    return was === "yes";
  };
  const w = {
    tables,
    broken,
    sb,
    messages: sent,
    /** They change their own answer, so the database notes it. */
    says(name: string, response: Response | null) {
      const wasIn = vote(name, response);
      if (wasIn === (response === "yes")) return;
      tables.night_changes.push({
        id: tables.night_changes.length + 1, night: NIGHT, user_id: name, player_name: name, came_in: response === "yes", at: iso(), due_at: iso(clock + MINUTE),
      });
    },
    /** A host changes it for them, so it doesn't. */
    hostSets: (name: string, response: Response | null) => void vote(name, response),
    /** "Poker tonight" goes out. */
    pokerTonight: () => void tables.push_sends.push({ kind: "game-day", ref: NIGHT, sent_at: iso() }),
    /** Moves the clock on, and gives what was sent on the way: "18:44 Toby: Ben's pulled out…". */
    async until(when: string) {
      const already = sent.length;
      const end = Date.parse(when);
      for (clock = Math.floor(clock / MINUTE) * MINUTE + MINUTE; clock < end; clock += MINUTE) {
        if (!broken.timer && tables.night_changes.some((c) => c.due_at !== null && String(c.due_at) <= iso())) w.errors.push(...(await checkDropOuts(sb, new Date(clock))).errors);
      }
      clock = end;
      return sent.slice(already).map((s) => `${s.at} ${s.to}: ${s.message.title} / ${s.message.body}`);
    },
    box: () => loadDropOuts(sb, NIGHT, new Date(clock)),
    dailyJob: () => catchUpDropOuts(sb, new Date(clock)),
    waiting: () => tables.night_changes.filter((c) => c.due_at !== null).length,
    errors: [] as string[],
  };
  return w;
}
const four = { Toby: "yes", Ben: "yes", Kai: "yes", Ann: "yes" } as const;
const withMaybes = { ...four, Liam: "maybe", Jake: "maybe" } as const;
const ASKED = "Can you make poker on Friday? / You said maybe, and we're now one short. Fri 29 Jan at 7:30pm, 3 in so far.";

beforeEach(() => {
  vi.mocked(sendPushToUsers).mockReset();
  vi.spyOn(console, "error").mockImplementation(() => {});
});

describe("someone pulls out", () => {
  it("asks the maybes and tells the host, within two minutes", async () => {
    const w = world(withMaybes);
    await w.until("2027-01-25T18:42:10Z");
    w.says("Ben", "no");
    expect(await w.until("2027-01-25T21:00:00Z")).toEqual([
      `18:44 Liam: ${ASKED}`,
      `18:44 Jake: ${ASKED}`,
      "18:44 Toby: Ben's pulled out of Friday / 3 left and you need 4. Liam and Jake said maybe, and they've been asked.",
    ]);
    expect(w.waiting()).toBe(0);
    expect(w.messages[0].message).toMatchObject({ type: "game-confirmed", webUrl: "/games/poll?date=2027-01-29", rsvp: { optionIds: ["fri"], lastDate: NIGHT } });
    expect(w.messages[2].message).toMatchObject({ webUrl: "/games/poll?date=2027-01-29&open=1", tag: "drop-out:2027-01-29" });
    expect(w.messages[2].message.type).toBeUndefined(); // hosts can't switch it off
  });

  it("still asks when there are enough", async () => {
    const w = world({ ...withMaybes, Eve: "yes", Fay: "yes" });
    w.says("Ben", "no");
    expect((await w.until("2027-01-25T13:00:00Z")).pop()).toBe(
      "12:01 Toby: Ben's pulled out of Friday / 5 still in, so it's on. Liam and Jake said maybe, and they've been asked.",
    );
  });

  it("doesn't ask them if they've only gone to maybe", async () => {
    const w = world({ ...four, Liam: "maybe" });
    w.says("Ben", "maybe");
    expect(await w.until("2027-01-25T13:00:00Z")).toEqual([
      `12:01 Liam: ${ASKED}`,
      "12:01 Toby: Ben's now a maybe for Friday / 3 left and you need 4. Liam said maybe too, and has been asked.",
    ]);
  });

  it("still says who, when they've deleted their account", async () => {
    const w = world(four);
    w.says("Ben", null);
    w.tables.users = w.tables.users.filter((u) => u.user_id !== "Ben");
    expect(await w.until("2027-01-25T13:00:00Z")).toEqual([
      "12:01 Toby: Ben's no longer in for Friday / 3 left and you need 4. Nobody said maybe. Tap to ask the group.",
    ]);
  });

  it("counts someone a host said was in", async () => {
    const w = world({ ...four, Ben: "no" });
    w.hostSets("Ben", "yes");
    w.says("Ben", "no");
    expect(await w.until("2027-01-25T13:00:00Z")).toHaveLength(1);
  });

  it("leaves the answer buttons off when the night's in the calendar twice, and counts everyone once", async () => {
    const w = world({ ...four, Liam: "maybe" });
    w.tables.poll_options.push({ id: "fri-2", game_date: NIGHT, start_time: "19:30:00" });
    w.tables.rsvps.push({ poll_option_id: "fri-2", user_id: "Kai", response: "no", updated_at: "2027-01-25T12:00:00Z" });
    w.says("Ben", "no");
    expect(await w.until("2027-01-25T13:00:00Z")).toHaveLength(2);
    expect(w.messages[0].message.body).toContain("3 in so far");
    expect(w.messages[0].message.rsvp).toBeUndefined();
  });
});

describe("what doesn't count", () => {
  it("a slip put right before anyone's told", async () => {
    const w = world(withMaybes);
    await w.until("2027-01-25T12:00:10Z");
    w.says("Ben", "no");
    await w.until("2027-01-25T12:00:50Z");
    w.says("Ben", "yes");
    expect(await w.until("2027-01-25T13:00:00Z")).toEqual([]);
    expect(w.waiting()).toBe(0);
  });

  it("a host putting them straight back in", async () => {
    const w = world(withMaybes);
    w.says("Ben", "no");
    w.hostSets("Ben", "yes");
    expect(await w.until("2027-01-25T13:00:00Z")).toEqual([]);
  });

  it("the only host pulling out", async () => {
    const w = world(withMaybes);
    w.says("Toby", "no");
    expect(await w.until("2027-01-25T13:00:00Z")).toEqual([]);
    expect(w.waiting()).toBe(0);
  });

  it("a night that's been called off", async () => {
    const w = world(withMaybes);
    w.says("Ben", "no");
    w.tables.push_sends = [];
    expect(await w.until("2027-01-25T13:00:00Z")).toEqual([]);
  });

  it("a change once it's started", async () => {
    const w = world(withMaybes, { start: "2027-01-29T19:30:00Z" });
    w.says("Ben", "no");
    expect(await w.until("2027-01-29T20:00:00Z")).toEqual([]);
    expect(w.waiting()).toBe(0);
  });
});

describe("more than one host", () => {
  it("tells the others when a host pulls out, and nobody about themselves", async () => {
    const w = world({ ...withMaybes, Sam: "yes" }, { hosts: ["Toby", "Sam"] });
    w.says("Sam", "no");
    expect((await w.until("2027-01-25T13:00:00Z")).filter((s) => /Toby|Sam/.test(s))).toEqual([
      "12:01 Toby: Sam's pulled out of Friday / 4 still in, so it's on. Liam and Jake said maybe, and they've been asked.",
    ]);
    w.says("Sam", "yes");
    await w.until("2027-01-25T14:00:00Z");
    w.says("Sam", "no");
    w.says("Ben", "no");
    const both = await w.until("2027-01-25T15:00:00Z");
    expect(both).toEqual([
      "14:01 Toby: Sam and Ben have pulled out of Friday / 3 left and you need 4. Liam and Jake have already been asked.",
      "14:01 Sam: Ben's pulled out of Friday / 3 left and you need 4. Liam and Jake have already been asked.",
    ]);
  });

  it("doesn't ask a host who said maybe", async () => {
    const w = world({ ...four, Toby: "maybe", Eve: "yes" });
    w.says("Ben", "no");
    expect(await w.until("2027-01-25T13:00:00Z")).toEqual([
      "12:01 Toby: Ben's pulled out of Friday / 3 left and you need 4. Nobody else said maybe. Tap to ask the group.",
    ]);
  });
});

describe("two people pulling out", () => {
  it("covers both with one alert when they're within a minute", async () => {
    const w = world(withMaybes);
    await w.until("2027-01-25T18:42:10Z");
    w.says("Ben", "no");
    await w.until("2027-01-25T18:43:30Z");
    w.says("Kai", "no");
    expect((await w.until("2027-01-25T20:00:00Z")).filter((s) => s.includes("Toby"))).toEqual([
      "18:45 Toby: Ben and Kai have pulled out of Friday / 2 left and you need 4. Liam and Jake said maybe, and they've been asked.",
    ]);
  });

  it("doesn't wait for ever while someone keeps changing their mind", async () => {
    const w = world(withMaybes);
    w.says("Ben", "no");
    for (let s = 40; s < 400; s += 40) {
      await w.until(new Date(Date.parse("2027-01-25T12:00:00Z") + s * 1000).toISOString());
      w.says("Kai", s % 80 ? "no" : "yes");
    }
    expect(w.messages.filter((m) => m.to === "Toby")[0].at).toBe("12:03");
  });

  it("says so when it's another one, and doesn't ask the maybes twice in a day", async () => {
    const w = world(withMaybes);
    w.says("Ben", "no");
    await w.until("2027-01-25T16:00:00Z");
    w.says("Kai", "no");
    expect(await w.until("2027-01-25T17:00:00Z")).toEqual([
      "16:01 Toby: Kai's pulled out of Friday too / 2 left and you need 4. Liam and Jake have already been asked.",
    ]);
    await w.until("2027-01-26T16:00:00Z");
    w.says("Ann", "no");
    expect((await w.until("2027-01-26T17:00:00Z")).map((s) => s.split(":")[1].slice(3))).toEqual(["Liam", "Jake", "Toby"]);
  });
});

describe("late at night", () => {
  it("tells the host straight away and asks the maybes at 8am", async () => {
    const w = world(withMaybes);
    await w.until("2027-01-25T23:15:00Z");
    w.says("Ben", "no");
    expect(await w.until("2027-01-26T07:59:00Z")).toEqual([
      "23:16 Toby: Ben's pulled out of Friday / 3 left and you need 4. Liam and Jake said maybe. They'll be asked in the morning.",
    ]);
    expect(await w.box()).toMatchObject({ asked: {}, later: ["Liam", "Jake"] });
    expect(await w.until("2027-01-26T12:00:00Z")).toEqual([`08:00 Liam: ${ASKED}`, `08:00 Jake: ${ASKED}`]);
    expect(w.waiting()).toBe(0);
  });

  it("doesn't ask whoever's just gone from in to maybe", async () => {
    const w = world(withMaybes, { start: "2027-01-25T23:15:00Z" });
    w.says("Ben", "maybe");
    expect((await w.until("2027-01-26T12:00:00Z")).map((s) => s.slice(0, 10))).toEqual(["23:16 Toby", "08:00 Liam", "08:00 Jake"]);
  });

  it("goes by UK time in summer", async () => {
    const w = world(withMaybes, { start: "2027-06-14T06:59:30Z" });
    for (const t of ["poll_options", "push_sends"]) for (const r of w.tables[t]) Object.assign(r, r.ref ? { ref: "2027-06-18" } : { game_date: "2027-06-18" });
    w.says("Ben", "no");
    w.tables.night_changes[0].night = "2027-06-18";
    expect((await w.until("2027-06-14T12:00:00Z"))[0]).toContain("07:01 Liam: Can you make poker on Friday?");
  });

  it("doesn't ask anyone if they're back in by the morning", async () => {
    const w = world(withMaybes);
    await w.until("2027-01-25T23:15:00Z");
    w.says("Ben", "no");
    await w.until("2027-01-26T07:00:00Z");
    w.says("Ben", "yes");
    expect(await w.until("2027-01-26T12:00:00Z")).toEqual(["07:01 Toby: Ben's in for Friday / You're back to 4, so it's on."]);
  });
});

describe("on the day", () => {
  const overnight = async () => {
    const w = world(withMaybes, { start: "2027-01-29T01:00:00Z" });
    w.says("Ben", "no");
    expect(await w.until("2027-01-29T08:00:30Z")).toEqual([
      "01:01 Toby: Ben's pulled out of tonight / 3 left and you need 4. It starts at 7:30pm. Liam and Jake said maybe. They'll be asked in the morning.",
    ]);
    return w;
  };

  it("lets 'Poker tonight' do the asking after a drop-out overnight", async () => {
    const w = await overnight();
    w.pokerTonight();
    expect(await w.until("2027-01-29T12:00:00Z")).toEqual([]);
    expect(await w.box()).toMatchObject({ asked: { Liam: "2027-01-29T08:00:30.000Z", Jake: "2027-01-29T08:00:30.000Z" }, later: [], noAlerts: [] });
  });

  it("asks anyone who's switched Game day off", async () => {
    const w = await overnight();
    w.tables.notification_preferences.push({ user_id: "Jake", game_day: false });
    w.pokerTonight();
    expect(await w.until("2027-01-29T12:00:00Z")).toEqual([
      "08:05 Jake: Can you make poker tonight? / You said maybe, and we're now one short. 7:30pm start, 3 in so far.",
    ]);
  });

  it("asks them itself if 'Poker tonight' hasn't gone by 9am", async () => {
    const w = await overnight();
    expect((await w.until("2027-01-29T12:00:00Z")).map((s) => s.slice(0, 10))).toEqual(["09:00 Liam", "09:00 Jake"]);
  });

  it("says they'll be asked soon if 'Poker tonight' is about to", async () => {
    const w = world(withMaybes, { start: "2027-01-29T08:00:00Z" });
    w.says("Ben", "no");
    expect(await w.until("2027-01-29T08:03:00Z")).toEqual([
      "08:01 Toby: Ben's pulled out of tonight / 3 left and you need 4. It starts at 7:30pm. Liam and Jake said maybe. They'll be asked soon.",
    ]);
  });

  it("asks straight away after that", async () => {
    const w = world(withMaybes, { start: "2027-01-29T08:00:00Z" });
    w.pokerTonight();
    await w.until("2027-01-29T15:00:00Z");
    w.says("Ben", "no");
    expect((await w.until("2027-01-29T16:00:00Z")).map((s) => s.split(" /")[0])).toEqual([
      "15:01 Liam: Can you make poker tonight?",
      "15:01 Jake: Can you make poker tonight?",
      "15:01 Toby: Ben's pulled out of tonight",
    ]);
  });

  it("only tells the host if it's starting", async () => {
    const w = world(withMaybes, { start: "2027-01-29T19:29:30Z" });
    w.says("Ben", "no");
    expect(await w.until("2027-01-29T20:00:00Z")).toEqual(["19:31 Toby: Ben's pulled out of tonight / 3 left and you need 4."]);
  });
});

describe("people it can't reach", () => {
  it("names them, and doesn't count them as asked", async () => {
    const w = world({ ...withMaybes, Sue: "maybe" });
    w.tables.web_push_subscriptions = w.tables.web_push_subscriptions.filter((s) => s.user_id !== "Jake");
    w.tables.notification_preferences.push({ user_id: "Sue", game_confirmed: false });
    w.says("Ben", "no");
    expect(await w.until("2027-01-25T13:00:00Z")).toEqual([
      `12:01 Liam: ${ASKED}`,
      "12:01 Toby: Ben's pulled out of Friday / 3 left and you need 4. Liam's been asked. Jake and Sue said maybe too, but haven't got alerts on.",
    ]);
    expect(await w.box()).toMatchObject({ asked: { Liam: "2027-01-25T12:01:00.000Z" }, noAlerts: ["Jake", "Sue"] });
  });

  it("doesn't say someone's been asked when the alert didn't get through", async () => {
    const w = world({ ...four, Liam: "maybe" });
    w.broken.phones.add("Liam");
    w.says("Ben", "no");
    expect(await w.until("2027-01-25T13:00:00Z")).toEqual([
      "12:01 Toby: Ben's pulled out of Friday / 3 left and you need 4. Liam said maybe. Tap to ask the group.",
    ]);
    expect((await w.box()).asked).toEqual({});
  });
});

describe("when something goes wrong", () => {
  it("tries the host again, without asking the maybes twice", async () => {
    const w = world({ ...four, Liam: "maybe" });
    w.broken.phones.add("Toby");
    w.says("Ben", "no");
    expect(await w.until("2027-01-25T12:09:00Z")).toEqual([`12:01 Liam: ${ASKED}`]);
    w.broken.phones.clear();
    expect(await w.until("2027-01-25T13:00:00Z")).toEqual([
      "12:11 Toby: Ben's pulled out of Friday / 3 left and you need 4. Liam's already been asked.",
    ]);
  });

  it("gives up after an hour", async () => {
    const w = world(four);
    w.broken.phones.add("Toby");
    w.says("Ben", "no");
    await w.until("2027-01-25T14:00:00Z");
    w.broken.phones.clear();
    expect(await w.until("2027-01-25T16:00:00Z")).toEqual([]);
    expect(w.waiting()).toBe(0);
  });

  it("looks again in five minutes if it can't read the votes", async () => {
    const w = world(four);
    w.broken.tables.add("rsvps");
    w.says("Ben", "no");
    expect(await w.until("2027-01-25T12:03:00Z")).toEqual([]);
    expect(w.errors).toEqual(["2027-01-29: reading the votes: no signal"]);
    w.broken.tables.clear();
    expect((await w.until("2027-01-25T13:00:00Z")).map((s) => s.slice(0, 10))).toEqual(["12:06 Toby"]);
  });

  it("two timers at once only send it once", async () => {
    const w = world(withMaybes);
    w.says("Ben", "no");
    const then = new Date("2027-01-25T12:01:00Z");
    await Promise.all([checkDropOuts(w.sb, then), checkDropOuts(w.sb, then)]);
    expect(w.messages.map((m) => m.to).sort()).toEqual(["Jake", "Liam", "Toby"]);
  });
});

describe("the daily job, at 8", () => {
  it("has nothing to do while the timer's working, even with maybes left overnight", async () => {
    const w = world(withMaybes, { start: "2027-01-25T23:00:00Z" });
    w.says("Ben", "no");
    await w.until("2027-01-26T08:00:30Z");
    expect(await w.dailyJob()).toEqual({});
    expect(w.messages.map((m) => m.to).sort()).toEqual(["Jake", "Liam", "Toby"]);
  });

  it("catches up and says so if the timer's stopped, but only the once", async () => {
    const w = world(withMaybes);
    w.broken.timer = true;
    w.says("Ben", "no");
    expect(await w.until("2027-01-26T08:00:30Z")).toEqual([]);
    expect(await w.dailyJob()).toEqual({ error: "the timer in the database isn't getting through" });
    expect(w.messages.map((m) => m.to).sort()).toEqual(["Jake", "Liam", "Toby"]);
    expect(await w.dailyJob()).toEqual({});
    expect(w.messages).toHaveLength(3);
  });

  it("tells nobody about a night that's been played", async () => {
    const w = world(withMaybes, { start: "2027-01-29T19:00:00Z" });
    w.broken.timer = true;
    w.says("Ben", "no");
    await w.until("2027-01-30T08:00:30Z");
    expect(await w.dailyJob()).toEqual({ error: "the timer in the database isn't getting through" });
    expect(w.messages).toEqual([]);
    expect(w.waiting()).toBe(0);
  });

  it("says so if it can't look", async () => {
    const w = world(withMaybes);
    w.broken.tables.add("night_changes");
    expect(await w.dailyJob()).toEqual({ error: "reading the changes: no signal" });
  });
});

describe("filling the gap", () => {
  it("tells the host when it's back to enough", async () => {
    const w = world(withMaybes);
    w.says("Ben", "no");
    await w.until("2027-01-25T13:00:00Z");
    w.says("Liam", "yes");
    expect(await w.until("2027-01-25T14:00:00Z")).toEqual(["13:01 Toby: Liam's in for Friday / You're back to 4, so it's on."]);
    w.says("Jake", "yes");
    expect(await w.until("2027-01-25T15:00:00Z")).toEqual([]);
  });

  it("doesn't if a host added the answer, if it's still short, or if nobody had pulled out", async () => {
    const w = world(withMaybes);
    w.says("Ben", "no");
    w.says("Kai", "no");
    await w.until("2027-01-25T13:00:00Z");
    w.says("Liam", "yes");
    expect(await w.until("2027-01-25T14:00:00Z")).toEqual([]);
    w.hostSets("Jake", "yes");
    expect(await w.until("2027-01-25T15:00:00Z")).toEqual([]);

    const locked = world({ ...four, Ben: "maybe" }); // locked in by hand with three
    locked.says("Ben", "yes");
    expect(await locked.until("2027-01-25T14:00:00Z")).toEqual([]);
  });
});

describe("the hosts' box", () => {
  it("leaves out someone who tapped yes by mistake, but not someone who was in for a while", async () => {
    const w = world(withMaybes);
    w.says("Liam", "yes");
    w.says("Liam", "maybe");
    expect((await w.box()).left).toEqual([]);
    await w.until("2027-01-25T13:00:00Z");
    expect((await w.box()).left).toEqual([]);
    w.says("Liam", "yes");
    await w.until("2027-01-25T14:00:00Z");
    w.says("Liam", "no");
    await w.until("2027-01-25T15:00:00Z");
    expect((await w.box()).left.map((l) => l.name)).toEqual(["Liam"]);
  });

  it("still says who's gone, and that the maybes will be asked, when the host's phone can't be reached", async () => {
    const w = world(withMaybes);
    w.broken.phones.add("Toby");
    w.says("Sam", "yes");
    await w.until("2027-01-25T23:00:00Z");
    w.says("Sam", "no");
    await w.until("2027-01-26T02:00:00Z");
    expect(await w.box()).toMatchObject({ left: [{ name: "Sam" }], asked: {}, later: ["Liam", "Jake"] });
  });

  it("doesn't say anyone will be asked when it's the only host who's gone", async () => {
    const w = world(withMaybes, { start: "2027-01-25T23:00:00Z" });
    w.says("Toby", "no");
    expect(await w.box()).toMatchObject({ left: [{ name: "Toby" }], later: [] });
  });

  it("says who's out and when, less anyone who's back", async () => {
    const w = world(withMaybes);
    w.says("Ben", "no");
    await w.until("2027-01-25T13:00:00Z");
    w.says("Kai", "maybe");
    w.says("Ann", "no");
    w.hostSets("Ann", "yes");
    await w.until("2027-01-25T14:00:00Z");
    expect(await w.box()).toEqual({
      left: [{ userId: "Ben", name: "Ben", at: "2027-01-25T12:00:00.000Z" }, { userId: "Kai", name: "Kai", at: "2027-01-25T13:00:00.000Z" }],
      asked: { Liam: "2027-01-25T12:01:00.000Z", Jake: "2027-01-25T12:01:00.000Z" },
      later: [],
      noAlerts: [],
    });
  });
});
