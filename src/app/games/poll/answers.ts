// Working out "Who's said what" (5.10): who's answered for which nights, who's
// still to, and what a host's tap means. Kept apart from the sheet so every case
// can be tested without drawing it.

import type { ConfirmOptions } from "@/components/ConfirmDialog";
import type { Answer, AnswerChange } from "@/lib/host-answers";
import { nameWith } from "@/lib/names";
import type { PollOption, Rsvp, RsvpResponse } from "@/lib/polls";
import { voteSavedMessage } from "@/lib/rsvp-client";

/** Someone a host can answer for, as /api/admin/answers lists them. */
export type AnswerPerson = {
  name: string;
  photo: string | null;
  /** Their login. Answering for someone without one makes it. */
  userId: string | null;
  onApp: boolean;
  /** They've been sent a link and haven't used it. */
  invited: boolean;
  /** Has played, is on the app or has been sent a link. Anyone else is behind "more". */
  regular: boolean;
};

/** Taps still being saved, by night and person. Null = being taken away. */
export type Unsaved = ReadonlyMap<string, Answer | null>;
/** `says` goes by the nights asked for, in the same order. */
export type AnswerRow = { person: AnswerPerson; says: (Answer | null)[]; answered: boolean };

export const personKey = (person: { name: string }) => person.name.toLowerCase();
export const slot = (optionId: string, person: { name: string }) => `${optionId} ${personKey(person)}`;

const DAY_MS = 86_400_000;
const THURSDAY_TO_MONDAY = 4;

/**
 * The nights still to come that go with this one: its weekend, Thursday to Monday
 * as on Next nights. A Tuesday or Wednesday stands alone.
 */
export function nightsTogether(options: readonly PollOption[], gameDate: string, todayIso: string): PollOption[] {
  const day = new Date(`${gameDate}T12:00:00Z`);
  const sinceThursday = (day.getUTCDay() + 3) % 7;
  const alone = sinceThursday > THURSDAY_TO_MONDAY;
  const shifted = (days: number) => new Date(day.getTime() + days * DAY_MS).toISOString().slice(0, 10);
  const from = alone ? gameDate : shifted(-sinceThursday);
  const to = alone ? gameDate : shifted(THURSDAY_TO_MONDAY - sinceThursday);
  return options
    .filter((o) => o.game_date >= from && o.game_date <= to && o.game_date >= todayIso)
    .sort((a, b) => a.game_date.localeCompare(b.game_date));
}

/** What everyone's said about these nights, counting taps still being saved. */
export function answerRows(people: readonly AnswerPerson[], nights: readonly PollOption[], rsvps: readonly Rsvp[], unsaved: Unsaved): AnswerRow[] {
  const saved = new Map(rsvps.map((r) => [`${r.poll_option_id} ${r.user_id}`, r]));
  return people.map((person) => {
    const says = nights.map((night) => {
      const tapped = unsaved.get(slot(night.id, person));
      if (tapped !== undefined) return tapped;
      const vote = person.userId ? saved.get(`${night.id} ${person.userId}`) : undefined;
      return vote ? { response: vote.response, addedBy: vote.added_by ?? null } : null;
    });
    return { person, says, answered: says.some((s) => s !== null) };
  });
}

/** How many are in for each night, including anyone who's joined since the list was read. */
export function countIn(nights: readonly PollOption[], rows: readonly AnswerRow[], rsvps: readonly Rsvp[]): number[] {
  const listed = new Set(rows.map((r) => r.person.userId));
  return nights.map(
    (night, i) =>
      rows.filter((r) => r.says[i]?.response === "yes").length +
      rsvps.filter((r) => r.poll_option_id === night.id && r.response === "yes" && !listed.has(r.user_id)).length,
  );
}

export const stillToAnswer = (rows: readonly AnswerRow[]) => rows.filter((r) => r.person.regular && !r.answered).length;

/** By name, with the host last in their group. `answered` is who to show as answered, which lags behind while a card's open. */
export function groupRows(rows: readonly AnswerRow[], answered: ReadonlySet<string>, hostId: string) {
  const isHost = (r: AnswerRow) => Number(r.person.userId === hostId);
  const sorted = [...rows].sort((a, b) => isHost(a) - isHost(b) || a.person.name.localeCompare(b.person.name));
  const done = (r: AnswerRow) => answered.has(personKey(r.person));
  return {
    waiting: sorted.filter((r) => !done(r) && r.person.regular),
    answered: sorted.filter(done),
    others: sorted.filter((r) => !done(r) && !r.person.regular),
  };
}

export type AnswerPlan = {
  changes: AnswerChange[];
  /** Answers of their own it would change, so the host's asked first. */
  theirs: { night: PollOption; response: RsvpResponse }[];
};

/**
 * What a tap changes. The same answer again takes it away, but only the player can
 * take away their own. More than one night means a button for all of them, which
 * never takes any away. `mine` = it's the host's own row.
 */
export function planTap(
  says: readonly (Answer | null)[],
  nights: readonly PollOption[],
  response: RsvpResponse,
  mine: boolean,
): AnswerPlan {
  const plan: AnswerPlan = { changes: [], theirs: [] };
  nights.forEach((night, i) => {
    const seen = says[i];
    const theirOwn = seen !== null && seen.addedBy === null && !mine;
    if (seen?.response === response) {
      if (nights.length === 1 && !theirOwn) plan.changes.push({ optionId: night.id, seen, response: null });
      return;
    }
    plan.changes.push({ optionId: night.id, seen, response });
    if (theirOwn) plan.theirs.push({ night, response: seen.response });
  });
  return plan;
}

/** Puts back what was there before, as whoever's answer it was. */
export function undoOf(changes: readonly AnswerChange[], addedBy: string | null): AnswerChange[] {
  return changes.map(({ optionId, seen, response }) => ({
    optionId,
    seen: response && { response, addedBy },
    response: seen?.response ?? null,
    addedBy: seen?.addedBy ?? null,
  }));
}

export const ANSWER_WORDS: Record<RsvpResponse, string> = { yes: "In", maybe: "Maybe", no: "Out" };
const SAYS: Record<RsvpResponse, string> = { yes: "in", maybe: "a maybe", no: "out" };

const nightName = (night: PollOption) =>
  new Date(`${night.game_date}T12:00:00Z`).toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" });
const listed = (parts: string[]) => (parts.length < 2 ? (parts[0] ?? "") : `${parts.slice(0, -1).join(", ")} and ${parts[parts.length - 1]}`);
export const allOf = (nights: readonly PollOption[]) => (nights.length === 2 ? "both" : `all ${nights.length}`);

/** What the pop-up says once it's saved. More than one night means a button for all of them. */
export function savedMessage(name: string, nights: readonly PollOption[], response: RsvpResponse | null, mine: boolean): string {
  const [night] = nights;
  if (nights.length === 1 && mine) return voteSavedMessage(response, night.game_date);
  if (response === null) return `Cleared ${name}'s answer for ${nightName(night)}`;
  const who = mine ? "You're" : nameWith(name, "is");
  return `${who} ${SAYS[response]} for ${nights.length === 1 ? nightName(night) : allOf(nights)}`;
}

/** Asked before a host changes answers someone gave on the app themselves. */
export function theirOwnQuestion(name: string, theirs: AnswerPlan["theirs"], response: RsvpResponse): ConfirmOptions {
  const many = theirs.length > 1;
  return {
    title: `Change ${name}'s own vote${many ? "s" : ""}?`,
    body: `${name} voted ${listed(theirs.map((t) => `${ANSWER_WORDS[t.response]} for ${nightName(t.night)}`))} on the app. This changes ${many ? "them" : "it"} to ${ANSWER_WORDS[response]}.`,
    confirmLabel: many ? "Change them" : "Change it",
    cancelLabel: many ? "Leave them" : "Leave it",
  };
}

type Names = Readonly<Record<string, { player_name: string }>>;

/** Who was told: "you", the host's name, or "the host" if they've left. */
export function hostTold(addedBy: string, myUserId: string | undefined, users: Names): string {
  return addedBy === myUserId ? "you" : (users[addedBy]?.player_name ?? "the host");
}

/** The small line under a name: where their answers came from, or that they're not on the app. */
export function howLine({ person, says }: AnswerRow, hostId: string, users: Names): string | null {
  const given = says.filter((s) => s !== null);
  if (given.length === 0) return person.onApp ? null : "Not on the app yet";
  const told = [...new Set(given.flatMap((s) => (s.addedBy ? [hostTold(s.addedBy, hostId, users)] : [])))].sort((a, b) => Number(b === "you") - Number(a === "you"));
  const voted = given.some((s) => s.addedBy === null);
  if (told.length === 0) return person.userId === hostId ? null : "Voted on the app";
  return `${voted ? "Voted, and told" : "Told"} ${listed(told)}`;
}
