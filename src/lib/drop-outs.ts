// Someone pulling out of a locked-in night (5.13): tells the hosts, and asks whoever said maybe.
// Server only, with the service role. What's said is in drop-out-words.ts.
//
// Votes go straight from phones to the database, so it's the database that notes someone going in or
// out (`night_changes`, supabase/migrations/20261222_drop_out_alerts.sql). Once a minute it calls
// /api/cron/drop-outs if any are due a look. `due_at` says when that is: a minute after the change,
// so a slip can be put right; five minutes on while it's being dealt with, so it's looked at again if
// that fails; the morning, if the maybes are being left until then; and empty once it's done.
// If that timer ever stops, the daily job (poll-housekeeping) catches up and tells the hosts it's broken.

import type { SupabaseClient } from "@supabase/supabase-js";
import { addDaysIso } from "@/lib/auto-confirm";
import { loadAutoConfirmSettingsOrThrow } from "@/lib/auto-confirm-settings";
import { gapFilledAlert, hostAlert, isNight, maybeAlert, type DropOuts, type Maybes, type NightNow } from "@/lib/drop-out-words";
import { londonWallTimeToDate, nightStarts, parseGameDate } from "@/lib/format";
import { optedOutUserIds } from "@/lib/notification-prefs";
import type { NotificationType } from "@/lib/notification-types";
import { sendPushToUsers } from "@/lib/push";
import { claimPushSend, reachablePushUserIds, releasePushSend, todayIsoLondon } from "@/lib/push-sends";

type Change = {
  id: number;
  night: string;
  user_id: string;
  player_name: string;
  /** False if they were in and aren't now. */
  came_in: boolean;
  at: string;
  due_at: string | null;
};
type Vote = { user_id: string; response: "yes" | "maybe" | "no"; updated_at: string };
type Rows = PromiseLike<{ data: unknown; error: { message: string } | null }>;

const MINUTE = 60_000;
/** The database's clock and ours can differ by a moment. */
const CLOCKS_DIFFER = 5_000;

const ms = (at: string | Date) => new Date(at).getTime();
const londonTime = (date: string, hour: number) => londonWallTimeToDate(parseGameDate(date)!, hour);

async function read<T>(what: string, query: Rows): Promise<T[]> {
  const { data, error } = await query;
  if (error) throw new Error(`reading the ${what}: ${error.message}`);
  return (data ?? []) as T[];
}

/** Everything about one night: who's saying what, who's gone in or out, and what's been sent. */
async function readNight(sb: SupabaseClient, date: string, now: Date) {
  const [options, people, sends, changes, { quorum }] = await Promise.all([
    read<{ id: string; start_time: string }>("night", sb.from("poll_options").select("id, start_time").eq("game_date", date)),
    read<{ user_id: string; player_name: string; is_admin: boolean }>("players", sb.from("users").select("user_id, player_name, is_admin")),
    read<{ kind: string; ref: string; sent_at: string }>("alerts sent", sb.from("push_sends").select("kind, ref, sent_at").like("ref", `${date}%`)),
    read<Change>("changes", sb.from("night_changes").select("*").eq("night", date).order("id")),
    loadAutoConfirmSettingsOrThrow(sb),
  ]);
  const optionIds = options.map((o) => o.id);
  const votes =
    optionIds.length === 0
      ? []
      : await read<Vote>("votes", sb.from("rsvps").select("user_id, response, updated_at").in("poll_option_id", optionIds).order("updated_at"));

  // A night can be in the calendar more than once. Yes beats maybe, and maybe beats no.
  const says = new Map<string, Vote>();
  for (const response of ["no", "maybe", "yes"]) {
    for (const vote of votes) if (vote.response === response) says.set(vote.user_id, vote);
  }
  const names = new Map(people.map((p) => [p.user_id, p.player_name]));
  const hosts = people.filter((p) => p.is_admin).map((p) => p.user_id);
  const saying = (response: string) => [...says.values()].filter((v) => v.response === response).map((v) => v.user_id);
  const startTime = options[0]?.start_time ?? "20:00";
  const standing: NightNow = { date, startTime, today: todayIsoLondon(now), inCount: saying("yes").length, quorum };

  return {
    ...standing,
    standing,
    optionIds,
    sends,
    changes,
    hosts,
    starts: nightStarts(date, startTime).getTime(),
    lockedIn: sends.some((s) => s.kind === "game-confirmed" && s.ref === date),
    /** When "Poker tonight" went out, on the day. It asks the maybes too. */
    pokerTonightAt: sends.find((s) => s.kind === "game-day" && s.ref === date)?.sent_at ?? null,
    answer: (userId: string) => says.get(userId) ?? null,
    isIn: (userId: string) => says.get(userId)?.response === "yes",
    /** Everyone saying maybe, less the hosts: they're told how it stands, not asked. */
    maybes: saying("maybe").filter((id) => !hosts.includes(id)),
    aHostSaysMaybe: saying("maybe").some((id) => hosts.includes(id)),
    nameOf: (change: { user_id: string; player_name?: string }) => names.get(change.user_id) ?? change.player_name ?? "Someone",
    told: (change: Change) => sends.some((s) => s.kind === "drop-out" && s.ref === `${date}:${change.id}`),
    /** False for the only host. They can't be told about themselves, and it can't be known if the night's still on. */
    isNews: (change: Change) => hosts.some((host) => host !== change.user_id),
  };
}
type Night = Awaited<ReturnType<typeof readNight>>;

/** Everyone who'd get this kind of alert: they've a phone set up for it, and haven't switched it off. */
async function whoGets(sb: SupabaseClient, type: NotificationType): Promise<Set<string>> {
  const [reachable, { ids: off }] = await Promise.all([reachablePushUserIds(sb), optedOutUserIds(sb, type)]);
  return new Set(reachable.filter((id) => !off.has(id)));
}

/** The maybes that "Poker tonight" has already asked. */
async function askedByPokerTonight(sb: SupabaseClient, night: Night): Promise<string[]> {
  const { pokerTonightAt } = night;
  if (!pokerTonightAt) return [];
  const gets = await whoGets(sb, "game-day");
  return night.maybes.filter((id) => gets.has(id) && ms(night.answer(id)!.updated_at) <= ms(pokerTonightAt));
}

/**
 * When the maybes can be asked, or null for now. Not between 10pm and 8am. On the day, "Poker tonight"
 * goes first, as it asks them too: it's due at 08:00 UTC, and Vercel can be up to an hour late with it.
 */
function askFrom({ date, today, pokerTonightAt }: Night, now: Date): Date | null {
  if (isNight(now)) {
    const eight = londonTime(today, 8);
    return now < eight ? eight : londonTime(addDaysIso(today, 1), 8);
  }
  if (date === today && !pokerTonightAt && now.getUTCHours() < 9) return new Date(now.getTime() + 5 * MINUTE);
  return null;
}

/** Asks everyone who said maybe, unless they've just pulled out, and says how far that's got with each. */
async function askTheMaybes(
  sb: SupabaseClient,
  night: Night,
  { justLeft, wait, pokerTonightCovers }: { justLeft: string[]; wait: boolean; pokerTonightCovers: boolean },
): Promise<Maybes> {
  const people = night.maybes.filter((id) => !justLeft.includes(id));
  const maybes: Maybes = { asked: [], already: [], later: [], noAlerts: [], notAsked: [] };
  if (people.length === 0) return maybes;
  const { date, optionIds } = night;
  const gets = await whoGets(sb, "game-confirmed");
  const covered = pokerTonightCovers ? await askedByPokerTonight(sb, night) : [];

  const ask = async (userId: string): Promise<keyof Maybes> => {
    if (covered.includes(userId)) return "already";
    if (!gets.has(userId)) return "noAlerts";
    if (wait) return "later";
    const ref = `${date}:${userId}:${night.today}`;
    const claim = await claimPushSend(sb, "drop-out-ask", ref);
    if (claim.status === "duplicate") return "already";
    if (claim.status === "error") return "notAsked";
    const { sent, errors } = await sendPushToUsers([userId], {
      ...maybeAlert(night.standing),
      webUrl: `/games/poll?date=${date}`,
      type: "game-confirmed",
      // One calendar entry only, or "I'm in" could land on the wrong one.
      ...(optionIds.length === 1 ? { rsvp: { optionIds, lastDate: date } } : {}),
    }, sb);
    if (errors.length > 0) console.error(`[drop-outs] ${date}: asking a maybe:`, errors.join("; "));
    if (sent > 0) return "asked";
    await releasePushSend(sb, "drop-out-ask", ref);
    return errors.length > 0 ? "notAsked" : "noAlerts";
  };
  const got = await Promise.all(people.map(ask));
  people.forEach((userId, i) => maybes[got[i]].push(night.nameOf({ user_id: userId })));
  return maybes;
}

/** Tells each host, once, about everyone but themselves. False if nothing got through, so it needs another go. */
async function tellTheHosts(
  sb: SupabaseClient,
  night: Night,
  changes: Change[],
  words: (about: Change[]) => { title: string; body: string },
): Promise<boolean> {
  const { date } = night;
  const news: Change[] = [];
  for (const change of changes) {
    const claim = await claimPushSend(sb, "drop-out", `${date}:${change.id}`);
    if (claim.status === "error") throw new Error(`claiming the hosts' alert: ${claim.error}`);
    if (claim.status === "claimed") news.push(change);
  }
  const results = await Promise.all(
    night.hosts.map(async (host) => {
      const about = news.filter((change) => change.user_id !== host);
      if (about.length === 0) return { sent: 0, errors: [] };
      return sendPushToUsers([host], { ...words(about), webUrl: `/games/poll?date=${date}&open=1`, tag: `drop-out:${date}` }, sb);
    }),
  );
  const errors = results.flatMap((r) => r.errors);
  if (errors.length > 0) console.error(`[drop-outs] ${date}: telling the hosts:`, errors.join("; "));
  if (errors.length === 0 || results.some((r) => r.sent > 0)) return true;
  await Promise.all(news.map((change) => releasePushSend(sb, "drop-out", `${date}:${change.id}`)));
  return false;
}

async function lookAgain(sb: SupabaseClient, changes: Change[], at: string | null): Promise<void> {
  if (changes.length === 0) return;
  const { error } = await sb.from("night_changes").update({ due_at: at }).in("id", changes.map((c) => c.id));
  if (error) throw new Error(`putting changes away: ${error.message}`);
}

async function dealWith(sb: SupabaseClient, date: string, due: Change[], now: Date): Promise<void> {
  const night = await readNight(sb, date, now);
  const age = (change: Change) => now.getTime() - ms(change.at);

  // If someone's changed theirs in the last minute, wait for that to settle too, so one alert covers
  // the lot. Not for more than three minutes, though.
  const settling = night.changes.filter((c) => c.due_at && age(c) < MINUTE && !due.some((d) => d.id === c.id));
  if (settling.length > 0 && Math.max(...due.map(age)) < 3 * MINUTE) {
    return lookAgain(sb, due, settling[settling.length - 1].due_at);
  }

  // Not once the night's over, if the timer's been stuck.
  const inTime = night.lockedIn && date >= night.today ? due.filter((c) => ms(c.at) < night.starts) : [];
  // Their first change says whether they were in before. What they're saying now is what counts.
  const first = new Map<string, Change>();
  for (const change of inTime) if (!night.told(change) && !first.has(change.user_id)) first.set(change.user_id, change);
  const left = [...first.values()].filter((c) => !c.came_in && !night.isIn(c.user_id));
  const came = [...first.values()].filter((c) => c.came_in && night.isIn(c.user_id));
  const news = left.filter(night.isNews);

  // Anyone who's just gone, and anyone who went last night, when the maybes were left until morning.
  const gone = inTime.filter((c) => !c.came_in && !night.isIn(c.user_id) && (night.told(c) || news.includes(c)));
  let maybes: Maybes | null = null;
  let later: Date | null = null;
  if (gone.length > 0 && now.getTime() < night.starts) {
    const { pokerTonightAt } = night;
    later = askFrom(night, now);
    maybes = await askTheMaybes(sb, night, {
      justLeft: gone.map((c) => c.user_id),
      wait: later !== null,
      pokerTonightCovers: pokerTonightAt !== null && gone.every((c) => ms(c.at) < ms(pokerTonightAt)),
    });
  }

  let through = true;
  if (news.length > 0) {
    const says = (change: Change) => night.answer(change.user_id)?.response as "no" | "maybe" | undefined;
    const known = night.changes.filter((c) => !c.came_in && night.told(c) && !night.isIn(c.user_id));
    through = await tellTheHosts(sb, night, news, (about) =>
      hostAlert(night.standing, about.map((c) => ({ name: night.nameOf(c), now: says(c) ?? null })), {
        maybes,
        others: night.aHostSaysMaybe || left.some((c) => says(c) === "maybe"),
        another: known.some((c) => !left.some((l) => l.user_id === c.user_id)),
        now,
      }),
    );
  } else if (
    came.length > 0 &&
    night.inCount >= night.quorum &&
    night.inCount - came.length < night.quorum &&
    night.changes.some((c) => !c.came_in && night.told(c))
  ) {
    through = await tellTheHosts(sb, night, came, (about) => gapFilledAlert(night.standing, about.map(night.nameOf)));
  }
  // They're due another look in five minutes as it is. After an hour of that, it's old news.
  if (!through && Math.min(...due.map(age)) < 60 * MINUTE) return;

  await lookAgain(sb, later ? due.filter((c) => !gone.includes(c)) : due, null);
  if (later) await lookAgain(sb, gone, later.toISOString());
}

/** Deals with every change that's due a look. */
export async function checkDropOuts(sb: SupabaseClient, now: Date = new Date()): Promise<{ nights: number; errors: string[] }> {
  const inMs = (n: number) => new Date(now.getTime() + n).toISOString();
  // Putting them off as they're read means two calls at once can't both deal with the same one.
  const due = await read<Change>(
    "changes due",
    sb.from("night_changes").update({ due_at: inMs(5 * MINUTE) }).lte("due_at", inMs(CLOCKS_DIFFER)).select("*"),
  );
  due.sort((a, b) => a.id - b.id);
  const dates = [...new Set(due.map((c) => c.night))];
  const errors: string[] = [];
  for (const date of dates) {
    try {
      await dealWith(sb, date, due.filter((c) => c.night === date), now);
    } catch (err) {
      errors.push(`${date}: ${err instanceof Error ? err.message : String(err)}`);
    }
  }
  return { nights: dates.length, errors };
}

/**
 * For the daily job. The timer never leaves a change more than a few minutes, so if one's well overdue the
 * timer isn't getting through. Deals with it now, and says so: whoever pulled out was told the host would know.
 */
export async function catchUpDropOuts(sb: SupabaseClient, now: Date = new Date()): Promise<{ error?: string }> {
  try {
    const overdue = new Date(now.getTime() - 15 * MINUTE).toISOString();
    const missed = await read("changes", sb.from("night_changes").select("id").lte("due_at", overdue));
    if (missed.length === 0) return {};
    const { errors } = await checkDropOuts(sb, now);
    return { error: ["the timer in the database isn't getting through", ...errors].join(", ") };
  } catch (err) {
    return { error: err instanceof Error ? err.message : String(err) };
  }
}

/** For the hosts' box on Polls: who's pulled out of a night, and how far asking the maybes has got. */
export async function loadDropOuts(sb: SupabaseClient, date: string, now: Date = new Date()): Promise<DropOuts> {
  const night = await readNight(sb, date, now);
  const [gets, covered] = await Promise.all([whoGets(sb, "game-confirmed"), askedByPokerTonight(sb, night)]);

  const asked: Record<string, string> = {};
  const note = (userId: string, at: string) => {
    if (!asked[userId] || ms(asked[userId]) < ms(at)) asked[userId] = at;
  };
  for (const { kind, ref, sent_at } of night.sends) if (kind === "drop-out-ask") note(ref.split(":")[1], sent_at);
  for (const userId of covered) note(userId, night.pokerTonightAt!);

  // Someone who taps yes by mistake and takes it back within a minute was never really in.
  const wasIn = (id: string) => {
    const theirs = night.changes.filter((c) => c.user_id === id);
    return theirs.some((c, i) => !c.came_in && (i === 0 || ms(c.at) - ms(theirs[i - 1].at) >= MINUTE));
  };
  // The last thing each person did. A host can have changed their answer since, so check that too.
  const last = [...new Map(night.changes.map((c) => [c.user_id, c])).values()].sort((a, b) => a.id - b.id);
  const left = last.filter((c) => !c.came_in && !night.isIn(c.user_id) && wasIn(c.user_id));
  const waiting = left.some((c) => c.due_at && night.isNews(c)) && askFrom(night, now) !== null;
  return {
    left: left.map((c) => ({ userId: c.user_id, name: night.nameOf(c), at: c.at })),
    asked,
    later: waiting ? night.maybes.filter((id) => gets.has(id)) : [],
    noAlerts: night.maybes.filter((id) => !gets.has(id) && !asked[id]),
  };
}
