import { describe, expect, it } from "vitest";
import type { Answer } from "@/lib/host-answers";
import type { PollOption, Rsvp, RsvpResponse } from "@/lib/polls";
import {
  answerRows, countIn, groupRows, howLine, nightsTogether, planTap, savedMessage, slot, stillToAnswer, theirOwnQuestion, undoOf,
  type AnswerPerson,
} from "./answers";

const night = (date: string): PollOption => ({ id: date, poll_id: "p", game_date: date, start_time: "19:30:00", label: "", is_bank_holiday: false });
const person = (name: string, more: Partial<AnswerPerson> = {}): AnswerPerson => ({
  name, photo: null, userId: `id-${name}`, onApp: true, invited: false, regular: true, ...more,
});
const vote = (name: string, date: string, response: RsvpResponse, added_by: string | null = null): Rsvp => ({
  id: `${name}-${date}`, poll_id: "p", poll_option_id: date, user_id: `id-${name}`, response, added_by, created_at: "", updated_at: "",
});
const HOST = "id-Toby";
const [FRI, SAT, SUN] = ["2026-12-25", "2026-12-26", "2026-12-27"].map(night);
const WEEKEND = [FRI, SAT, SUN];
const told = (response: RsvpResponse): Answer => ({ response, addedBy: HOST });
const own = (response: RsvpResponse): Answer => ({ response, addedBy: null });

describe("which nights go together", () => {
  const all = ["2026-12-31", "2027-01-01", "2027-01-02", "2027-01-05", "2027-01-06", "2027-01-08", ...["24", "25", "26", "27"].map((d) => `2027-12-${d}`)]
    .map(night);
  const together = (date: string, today = "2026-12-22") => nightsTogether(all, date, today).map((n) => n.game_date);

  it.each(["2026-12-31", "2027-01-01", "2027-01-02"])("gives the whole weekend from %s, across the new year", (date) => {
    expect(together(date)).toEqual(["2026-12-31", "2027-01-01", "2027-01-02"]);
  });
  it.each(["2027-12-24", "2027-12-27"])("gives all four nights from %s", (date) => {
    expect(together(date)).toHaveLength(4);
  });
  it("keeps a Tuesday or Wednesday to itself", () => {
    expect(together("2027-01-05")).toEqual(["2027-01-05"]);
    expect(together("2027-01-06")).toEqual(["2027-01-06"]);
    expect(together("2027-01-08")).toEqual(["2027-01-08"]);
  });
  it("leaves out nights that have been", () => {
    expect(together("2027-01-01", "2027-01-01")).toEqual(["2027-01-01", "2027-01-02"]);
  });
});

describe("who's said what", () => {
  const people = [person("Ben"), person("Harry", { userId: null, onApp: false }), person("Toby"), person("Zed", { userId: null, onApp: false, regular: false })];
  const rsvps = [vote("Ben", FRI.id, "yes"), vote("Toby", FRI.id, "yes"), vote("Toby", SAT.id, "no"), vote("New", FRI.id, "yes"), vote("Ben", "2027-01-01", "no")];

  it("lines answers up with the nights", () => {
    const rows = answerRows(people, WEEKEND, rsvps, new Map());
    expect(rows.map((r) => r.says.map((s) => s?.response ?? null))).toEqual([["yes", null, null], [null, null, null], ["yes", "no", null], [null, null, null]]);
    expect(rows.map((r) => r.answered)).toEqual([true, false, true, false]);
  });
  it("shows taps before they're saved, even for someone with no login", () => {
    const unsaved = new Map([[slot(FRI.id, person("harry")), told("yes")], [slot(FRI.id, person("Ben")), null]]);
    const rows = answerRows(people, WEEKEND, rsvps, unsaved);
    expect(rows[1]).toMatchObject({ answered: true, says: [{ response: "yes", addedBy: HOST }, null, null] });
    expect(rows[0].answered).toBe(false);
  });
  it("counts everyone who's in, whether or not they're on the list yet", () => {
    expect(countIn(WEEKEND, answerRows(people, WEEKEND, rsvps, new Map()), rsvps)).toEqual([3, 0, 0]);
  });
  it("only counts people who've played or been asked as still to answer", () => {
    expect(stillToAnswer(answerRows(people, WEEKEND, rsvps, new Map()))).toBe(1);
  });
  it("puts names in order, with the host last and people who haven't played apart", () => {
    const rows = answerRows([person("Toby"), person("tristan"), person("Ben"), person("Zed", { regular: false }), person("Al")], WEEKEND, [], new Map());
    const names = (list: typeof rows) => list.map((r) => r.person.name);
    const groups = groupRows(rows, new Set(["al"]), HOST);
    expect(names(groups.waiting)).toEqual(["Ben", "tristan", "Toby"]);
    expect(names(groups.answered)).toEqual(["Al"]);
    expect(names(groups.others)).toEqual(["Zed"]);
  });
  it("lists someone who hasn't played once they've been answered for", () => {
    const groups = groupRows(answerRows([person("Zed", { regular: false })], WEEKEND, [], new Map()), new Set(["zed"]), HOST);
    expect(groups.answered).toHaveLength(1);
    expect(groups.others).toHaveLength(0);
  });
});

describe("what a tap does", () => {
  it("fills a blank", () => {
    expect(planTap([null], [FRI], "yes", false)).toEqual({ changes: [{ optionId: FRI.id, seen: null, response: "yes" }], theirs: [] });
  });
  it("changes or takes away what a host added, without asking", () => {
    expect(planTap([told("yes")], [FRI], "no", false)).toEqual({ changes: [{ optionId: FRI.id, seen: told("yes"), response: "no" }], theirs: [] });
    expect(planTap([told("yes")], [FRI], "yes", false).changes).toEqual([{ optionId: FRI.id, seen: told("yes"), response: null }]);
  });
  it("asks before changing a player's own vote, and never takes it away", () => {
    expect(planTap([own("no")], [FRI], "yes", false).theirs).toEqual([{ night: FRI, response: "no" }]);
    expect(planTap([own("no")], [FRI], "no", false)).toEqual({ changes: [], theirs: [] });
  });
  it("lets the host do as they like with their own", () => {
    expect(planTap([own("yes")], [FRI], "yes", true)).toEqual({ changes: [{ optionId: FRI.id, seen: own("yes"), response: null }], theirs: [] });
    expect(planTap([own("yes")], [FRI], "no", true).theirs).toEqual([]);
  });
  it("only touches the nights that differ when it's for all of them", () => {
    const plan = planTap([told("yes"), own("no"), null], WEEKEND, "yes", false);
    expect(plan.changes.map((c) => [c.optionId, c.response])).toEqual([[SAT.id, "yes"], [SUN.id, "yes"]]);
    expect(plan.theirs).toEqual([{ night: SAT, response: "no" }]);
    expect(planTap([told("yes"), told("yes"), told("yes")], WEEKEND, "yes", false).changes).toEqual([]);
  });
  it("undoes back to whoever's answer it was", () => {
    const { changes } = planTap([null, own("no"), told("maybe")], WEEKEND, "yes", false);
    expect(undoOf(changes, HOST)).toEqual([
      { optionId: FRI.id, seen: told("yes"), response: null, addedBy: null },
      { optionId: SAT.id, seen: told("yes"), response: "no", addedBy: null },
      { optionId: SUN.id, seen: told("yes"), response: "maybe", addedBy: HOST },
    ]);
    // Taking one away, then changing your mind.
    expect(undoOf(planTap([told("no")], [FRI], "no", false).changes, HOST)).toEqual([{ optionId: FRI.id, seen: null, response: "no", addedBy: HOST }]);
  });
});

describe("the words", () => {
  it("says what was saved", () => {
    expect(savedMessage("Ben", [FRI], "yes", false)).toBe("Ben's in for Fri 25 Dec");
    expect(savedMessage("Ben", [SUN], "maybe", false)).toBe("Ben's a maybe for Sun 27 Dec");
    expect(savedMessage("Chris", [SAT], "no", false)).toBe("Chris is out for Sat 26 Dec");
    expect(savedMessage("Ben", [FRI], null, false)).toBe("Cleared Ben's answer for Fri 25 Dec");
    expect(savedMessage("Ben", WEEKEND, "yes", false)).toBe("Ben's in for all 3");
    expect(savedMessage("James", [FRI, SAT], "no", false)).toBe("James is out for both");
    expect(savedMessage("Toby", WEEKEND, "yes", true)).toBe("You're in for all 3");
    expect(savedMessage("Toby", [FRI], "yes", true)).toBe("You're in for Fri 25 Dec");
    expect(savedMessage("Toby", [FRI], null, true)).toBe("Vote cleared for Fri 25 Dec");
  });
  it("asks about their own votes by name and night", () => {
    expect(theirOwnQuestion("Ben", [{ night: SAT, response: "no" }], "yes")).toMatchObject({
      title: "Change Ben's own vote?",
      body: "Ben voted Out for Sat 26 Dec on the app. This changes it to In.",
    });
    expect(theirOwnQuestion("Ben", [{ night: FRI, response: "no" }, { night: SAT, response: "maybe" }], "yes")).toMatchObject({
      title: "Change Ben's own votes?",
      body: "Ben voted Out for Fri 25 Dec and Maybe for Sat 26 Dec on the app. This changes them to In.",
    });
  });
  it("says where their answers came from", () => {
    const users = { "id-Kai": { player_name: "Kai" } };
    const line = (says: (Answer | null)[], who = person("Ben")) => howLine({ person: who, says, answered: true }, HOST, users);
    const kai = (response: RsvpResponse): Answer => ({ response, addedBy: "id-Kai" });
    expect(line([null, null])).toBeNull();
    expect(line([null], person("Harry", { onApp: false }))).toBe("Not on the app yet");
    expect(line([own("yes"), null])).toBe("Voted on the app");
    expect(line([told("yes"), told("no")])).toBe("Told you");
    expect(line([kai("yes"), told("no")])).toBe("Told you and Kai");
    expect(line([own("yes"), told("no")])).toBe("Voted, and told you");
    expect(line([{ response: "yes", addedBy: "gone" }])).toBe("Told the host");
    expect(line([own("yes")], person("Toby"))).toBeNull();
    expect(line([kai("yes")], person("Toby"))).toBe("Told Kai");
  });
});
