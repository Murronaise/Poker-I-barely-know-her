// What's said when someone pulls out of a locked-in night (5.13): the alerts to the hosts and to the
// people who said maybe, the hosts' box on Polls, and the WhatsApp message. No reading or sending
// here, so every case can be tested and the browser can use it too.
// The approved wording is in docs/handoff/drop-out/README.md.

import { clockTime, formatIsoDateShort, formatStartTime, gameDateKey } from "./format";
import { namesPreview, nameWith } from "./names";

/** A locked-in night and how it stands. `today` is the UK date. */
export type NightNow = { date: string; startTime: string; today: string; inCount: number; quorum: number };

/** Someone who was in and isn't now. No answer (null) means they took theirs away. */
export type Leaver = { name: string; now: "no" | "maybe" | null };

/** The names of everyone who said maybe, by where asking them has got to. */
export type Maybes = {
  /** Asked just now (or, in the hosts' box, asked at all). */
  asked: string[];
  /** Asked earlier today, so not asked again. */
  already: string[];
  /** Not asked yet: it's the middle of the night, or "Poker tonight" is about to ask them. */
  later: string[];
  /** Can't be asked: no alerts on. */
  noAlerts: string[];
  /** Nobody's asked them, because they said maybe after the last person pulled out. */
  notAsked: string[];
};

/** What a host's phone gets from /api/admin/drop-outs, for one night. People are by login. */
export type DropOuts = {
  /** Whoever took themselves out of the night and isn't back in, oldest first. */
  left: { userId: string; name: string; at: string }[];
  /** When each person who said maybe was last asked. */
  asked: Record<string, string>;
  later: string[];
  noAlerts: string[];
};

const DAY_MS = 86_400_000;
const daysFrom = (from: string, to: string) => Math.round((Date.parse(to) - Date.parse(from)) / DAY_MS);
const weekday = (iso: string) => new Date(`${iso}T12:00:00Z`).toLocaleDateString("en-GB", { weekday: "long", timeZone: "UTC" });
/** "29 Jan" */
const dayAndMonth = (iso: string) => formatIsoDateShort(iso).split(" ").slice(1).join(" ");
/** "18:42", for telling whether it's night. */
const clock = new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/London", hour: "2-digit", minute: "2-digit" });
const sentences = (...parts: (string | false | null)[]) => parts.filter(Boolean).join(" ");

/** "tonight", "tomorrow", "Friday" when it's within six days, or "Fri 29 Jan". */
export function nightName(date: string, today: string): string {
  const days = daysFrom(today, date);
  if (days === 0) return "tonight";
  if (days === 1) return "tomorrow";
  return days > 1 && days <= 6 ? weekday(date) : formatIsoDateShort(date);
}
/** "tonight", "on Friday" */
const onNight = (date: string, today: string) => (daysFrom(today, date) > 1 ? "on " : "") + nightName(date, today);

const WORDS = ["none", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine"];
const howShort = ({ inCount, quorum }: NightNow) => `${WORDS[quorum - inCount] ?? quorum - inCount} short`;

const have = (names: string[]) => (names.length === 1 ? nameWith(names[0], "has") : `${namesPreview(names)} have`);
const are = (names: string[]) => (names.length === 1 ? nameWith(names[0], "is") : `${namesPreview(names)} are`);
/** How many are named when the host has to ask them themselves. */
const MOST_NAMED = 6;

/** Nobody who said maybe is asked between 10pm and 8am. */
export function isNight(now: Date): boolean {
  const time = clock.format(now);
  return time >= "22:00" || time < "08:00";
}

/** Who said maybe and what's been done about it. `others`: someone who isn't listed says maybe as well. */
function maybesLine({ asked, already, later, noAlerts, notAsked }: Maybes, others: boolean, now: Date): string {
  const groups = [asked, already, later, noAlerts, notAsked].filter((names) => names.length > 0).length;
  if (groups === 0) return others ? "Nobody else said maybe." : "Nobody said maybe.";
  const saidMaybe = (names: string[], too: boolean, most?: number) => `${namesPreview(names, most)} said maybe${too ? " too" : ""}`;
  return sentences(
    asked.length > 0 &&
      (groups === 1
        ? `${saidMaybe(asked, others)}, and ${asked.length > 1 ? "they've" : "has"} been asked.`
        : `${have(asked)} been asked.`),
    already.length > 0 && `${have(already)} already been asked.`,
    later.length > 0 && `${saidMaybe(later, others)}. They'll be asked ${isNight(now) ? "in the morning" : "soon"}.`,
    notAsked.length > 0 && `${saidMaybe(notAsked, others || asked.length + already.length + later.length > 0, MOST_NAMED)}.`,
    noAlerts.length > 0 &&
      `${saidMaybe(noAlerts, others || groups > 1, MOST_NAMED)}, but ${noAlerts.length > 1 ? "haven't" : "hasn't"} got alerts on.`,
  );
}

/** To the hosts: someone's pulled out. */
export function hostAlert(
  night: NightNow,
  left: readonly Leaver[],
  more: {
    /** Null once the night's started, when nobody's asked any more. */
    maybes: Maybes | null;
    /** Someone who isn't in `maybes` says maybe as well: whoever's just changed to it, or a host. */
    others: boolean;
    /** The hosts already know about somebody else. */
    another: boolean;
    now: Date;
  },
): { title: string; body: string } {
  const { inCount, quorum } = night;
  const { maybes } = more;
  const name = nightName(night.date, night.today);
  const names = left.map((l) => l.name);
  const nowMaybe = left.filter((l) => l.now === "maybe").map((l) => l.name);
  const allMaybe = nowMaybe.length === left.length;
  const short = inCount < quorum;
  const askable = maybes !== null && maybes.asked.length + maybes.already.length + maybes.later.length > 0;

  const title = allMaybe
    ? `${are(names)} now ${names.length > 1 ? "maybes" : "a maybe"} for ${name}`
    : left.every((l) => l.now === null)
      ? `${are(names)} no longer in for ${name}`
      : `${have(names)} pulled out of ${name}${more.another ? " too" : ""}`;

  return {
    title,
    body: sentences(
      !short && `${inCount} still in, so it's on.`,
      short && (inCount === 0 ? `Nobody's left, and you need ${quorum}.` : `${inCount} left and you need ${quorum}.`),
      short && maybes !== null && night.date === night.today && `It starts at ${formatStartTime(night.startTime)}.`,
      !allMaybe && nowMaybe.length > 0 && `${are(nowMaybe)} now ${nowMaybe.length > 1 ? "maybes" : "a maybe"}.`,
      maybes !== null && (short || askable || maybes.noAlerts.length > 0) && maybesLine(maybes, more.others, more.now),
      short && maybes !== null && !askable && "Tap to ask the group.",
    ),
  };
}

/** To the hosts: people have come in, and it's back to enough. */
export function gapFilledAlert(night: NightNow, names: string[]): { title: string; body: string } {
  return {
    title: `${are(names)} in for ${nightName(night.date, night.today)}`,
    body: `You're ${night.inCount > night.quorum ? "up" : "back"} to ${night.inCount}, so it's on.`,
  };
}

/** To someone who said maybe. It never says who dropped out. */
export function maybeAlert(night: NightNow): { title: string; body: string } {
  const time = formatStartTime(night.startTime);
  const name = nightName(night.date, night.today);
  const short = formatIsoDateShort(night.date);
  const when = name === "tonight" || name === short ? `${time} start` : `${short} at ${time}`;
  return {
    title: `Can you make poker ${onNight(night.date, night.today)}?`,
    body: `You said maybe, and ${night.inCount < night.quorum ? `we're now ${howShort(night)}` : "someone's dropped out"}. ${when}, ${night.inCount || "nobody"} in so far.`,
  };
}

/** The WhatsApp message a host sends the group. */
export function groupMessage(night: NightNow, link: string): string {
  const name = nightName(night.date, night.today);
  const dated = name === "tonight" || name === formatIsoDateShort(night.date);
  const when = `${dated ? "" : `${dayAndMonth(night.date)}, `}${formatStartTime(night.startTime)}`;
  return `🃏 We're ${howShort(night)} for poker ${onNight(night.date, night.today)} (${when}). Can anyone make it?\n👉 ${link}`;
}

/** Said to whoever's just pulled out, by the hosts' names. Nothing if there's no other host. */
export const hostsWillBeTold = (hosts: string[]) => (hosts.length > 0 ? `${namesPreview(hosts)} will be told.` : null);

/** "18:42" today, "Monday" in the last six days, or "5 Jan". */
function whenWas(at: string, now: Date): { text: string; on: "at" | "on" } {
  const day = gameDateKey(new Date(at));
  const days = daysFrom(day, gameDateKey(now));
  if (days === 0) return { text: clockTime(at), on: "at" };
  return { text: days <= 6 ? weekday(day) : dayAndMonth(day), on: "on" };
}

/**
 * The hosts' box on a locked-in night that's short: who pulled out and when, and who's been asked.
 * `notes` go beside people's names. `says` is what's on screen now, which can be newer than `dropOuts`,
 * and `dropOuts` is null if it couldn't be read.
 */
export function shortBox(
  dropOuts: DropOuts | null,
  says: { yes: readonly string[]; maybe: readonly string[] },
  nameOf: (userId: string) => string | undefined,
  now: Date,
): { text: string; notes: Record<string, string> } {
  const { left, asked, later, noAlerts } = dropOuts ?? { left: [], asked: {}, later: [], noAlerts: [] };
  const gone = left.filter((l) => !says.yes.includes(l.userId));
  // "Ben and Kai pulled out on Tuesday", or "Ben pulled out at 18:42 and Kai at 19:05".
  const told: { names: string[]; did: string; when: string }[] = [];
  for (const l of gone) {
    const { text, on } = whenWas(l.at, now);
    const [name, did, when] = [nameOf(l.userId) ?? l.name, says.maybe.includes(l.userId) ? "changed to maybe" : "pulled out", `${on} ${text}`];
    const last = told.at(-1);
    if (last?.did === did && last.when === when) last.names.push(name);
    else told.push({ names: [name], did, when });
  }
  const parts = told.map(({ names, did, when }, i) => `${namesPreview(names, names.length)}${did === told[i - 1]?.did ? "" : ` ${did}`} ${when}`);

  const groups: Maybes = { asked: [], already: [], later: [], noAlerts: [], notAsked: [] };
  const notes: Record<string, string> = {};
  for (const id of says.maybe) {
    if (noAlerts.includes(id)) notes[id] = "no alerts on";
    else if (asked[id]) notes[id] = `asked ${whenWas(asked[id], now).text}`;
    if (gone.some((l) => l.userId === id)) continue;
    const group = noAlerts.includes(id) ? "noAlerts" : later.includes(id) ? "later" : asked[id] ? "asked" : "notAsked";
    groups[group].push(nameOf(id) ?? "Someone");
  }
  const others = gone.some((l) => says.maybe.includes(l.userId));
  return { text: sentences(parts.length > 0 && `${namesPreview(parts, parts.length)}.`, maybesLine(groups, others, now)), notes };
}
