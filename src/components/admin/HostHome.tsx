// Host tools, drawn on the server: what's in each of the six boxes, and what's waiting for the host.
// Every look-up catches its own failure, so one that breaks says so in its own place and nowhere else.

import type { SupabaseClient } from "@supabase/supabase-js";
import { Play, Plus } from "@/components/icons";
import PlayerAvatar from "@/components/PlayerAvatar";
import HostCabinet, { type Box, type Job } from "@/components/admin/HostCabinet";
import Fold from "@/components/vault/Fold";
import { GO } from "@/components/vault/kit";
import Row, { Heading, type RowTone } from "@/components/vault/Row";
import { loadAdminAlertsStatus } from "@/lib/admin-alerts-status";
import { clockTime } from "@/lib/format";
import { fetchEffectiveGamesOrThrow } from "@/lib/game-store";
import { askingToJoin } from "@/lib/groups/joining-db";
import Link from "@/lib/groups/nav";
import { createGroupClient } from "@/lib/groups/service";
import { hostHere } from "@/lib/groups/settings";
import { ledgersByBanker, loadAllSettlements, moneyTotals } from "@/lib/ledger";
import { fetchActiveLiveGame } from "@/lib/live-games-active";
import { formatMoneyPence } from "@/lib/money";
import { fetchPollTiles, type PollTile } from "@/lib/poll-og-data";
import { fetchPushSendRefs, formatIsoDateShort, formatStartTime, todayIsoLondon } from "@/lib/push-sends";
import { selectGameDayGroups } from "@/lib/reminder-recipients";

// ---- Money ------------------------------------------------------------------

async function loadMoney(sb: SupabaseClient) {
  try {
    const [games, settlements] = await Promise.all([fetchEffectiveGamesOrThrow(sb, true), loadAllSettlements(sb, { throwOnError: true })]);
    const ledgers = ledgersByBanker(games, settlements);
    // "You" is only right while the host holds all of it.
    return { ...moneyTotals(ledgers), hosts: ledgers.every((l) => l.ledger.size === 0 || l.banker === hostHere()) };
  } catch {
    return null;
  }
}

// ---- Scheduled jobs (F5) --------------------------------------------------
//
// "Alert Toby when a scheduled job fails" — the alert-on-failure half lives
// in src/lib/admin-alert.ts + each cron route's outer try/catch. This is
// the other half: a "Last run: OK, 08:00" line per job, read from
// `cron_runs` (migration: supabase/migrations/20261213_cron_runs.sql —
// STATUS: NOT YET APPLIED anywhere yet). Until that migration is applied,
// the table doesn't exist in any environment, so a missing-relation error
// here is expected, not a bug — show a neutral "not yet tracked" note
// and never crash the page over it.
//
// They're the whole app's jobs, so only its owner sees them, here and in the database.

const CRON_JOBS: { job: string; label: string }[] = [
  { job: "poll-housekeeping", label: "Locking in nights, and reminders" },
  { job: "settlement-reminders", label: "Payment reminders" },
  { job: "weekly-backup", label: "Weekly backup" },
];

type CronRunRow = { job: string; last_run_at: string; ok: boolean; error: string | null };

async function loadCronRuns(sb: SupabaseClient): Promise<CronRunRow[] | null | "missing"> {
  try {
    const { data, error } = await sb.from("cron_runs").select("job, last_run_at, ok, error");
    if (error) {
      // 42P01 = undefined_table — the migration hasn't been applied yet in
      // this environment. That's an expected state, not a failure.
      if (error.code === "42P01" || /relation .* does not exist/i.test(error.message)) {
        return "missing";
      }
      return null;
    }
    return (data ?? []) as CronRunRow[];
  } catch {
    return null;
  }
}

// ---- Poll ---------------------------------------------------------------------
//
// Shows the next upcoming Yearly Calendar date and its yes count — the same
// public-safe tile data the share-image routes use (src/lib/poll-og-data.ts),
// read with the service client the same way AlertsSection/CronStatusSection
// above do. Before G1 (14 Dec 2026) this read the old per-weekend `polls`
// row instead, which meant the card said "No open poll" once the group
// switched entirely to the Yearly Calendar (that poll's own row is dated
// 1 Jan, long before the "upcoming weekend" window this card used to filter
// on) — fixed by switching to the same next-date lookup the poll poster uses.

function fmtDate(iso: string): string {
  const d = new Date(`${iso}T12:00:00`);
  return d.toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short" });
}

async function loadNextPollTile(groupId: string): Promise<PollTile | null | "error"> {
  try {
    const result = await fetchPollTiles(createGroupClient(groupId));
    if (!result.ok) return "error";
    return result.tiles[0] ?? null;
  } catch {
    return "error";
  }
}

// ---- Tonight (F2) -----------------------------------------------------------
//
// Read-only cousin of sendGameDayReminders's own "is today a confirmed game
// day?" check (src/lib/game-day-reminders.ts, ~lines 39-70) — same tables,
// same push_sends idempotency key, just nothing is sent. Lets the admin see
// who's in and who hasn't answered, with a shortcut into Create Game.
//
// There is no stored venue to show here: poll_options (the calendar day
// table) has no venue column, venue is a client-side-only preference
// (src/lib/local-store.ts's getVenue/setVenue, set at Create Game time), and
// this is a server component — it genuinely cannot know it ahead of time.
//
// Unlike the reminder, this goes by everyone with a login, not just people with
// alerts on: someone who's in still needs a seat, and most people a host
// answers for won't have alerts.

type TonightSummary = {
  date: string;
  time: string;
  inNames: string[];
  inCount: number;
  unansweredCount: number;
};

async function loadTonight(sb: SupabaseClient): Promise<TonightSummary | null | "error"> {
  try {
    const date = todayIsoLondon();
    const confirmed = await fetchPushSendRefs(sb, "game-confirmed", [date]);
    if (confirmed.error) return "error";
    if (!confirmed.refs.has(date)) return null;

    const { data: optionRows, error: optionsErr } = await sb
      .from("poll_options")
      .select("id, start_time")
      .eq("game_date", date);
    if (optionsErr) return "error";
    const options = (optionRows ?? []) as { id: string; start_time: string | null }[];
    if (options.length === 0) return null;
    const optionIds = options.map((o) => o.id);

    const [votes, directory] = await Promise.all([
      sb.from("rsvps").select("user_id, response").in("poll_option_id", optionIds),
      sb.from("user_directory").select("user_id, player_name"),
    ]);
    if (votes.error || directory.error) return "error";
    const rsvps = votes.data as { user_id: string; response: string }[];
    const names = new Map((directory.data as { user_id: string; player_name: string }[]).map((u) => [u.user_id, u.player_name]));
    const groups = selectGameDayGroups({ reachableUserIds: [...names.keys()], rsvps });
    const inNames = groups.in.map((id) => names.get(id) ?? "").filter(Boolean).sort((a, b) => a.localeCompare(b));

    return {
      date,
      time: formatStartTime(options.find((o) => o.start_time)?.start_time),
      inNames,
      inCount: groups.inCount,
      unansweredCount: groups.maybe.length + groups.unanswered.length,
    };
  } catch {
    return "error";
  }
}

/** How many messages nobody's opened yet. Only the app's owner gets them. */
async function newMessages(sb: SupabaseClient): Promise<number> {
  const { count } = await sb.from("feedback").select("id", { count: "exact", head: true }).eq("status", "new");
  return count ?? 0;
}

const many = (n: number, one: string, more = `${one}s`) => `${n} ${n === 1 ? one : more}`;
const row = (icon: string, title: string, detail: string, href: string, rest: Partial<Job> = {}): Job => ({ icon, title, detail, href, ...rest });

/** What each job is, and which box it's kept in. The same whatever's been found out. */
function boxes(owner: boolean) {
  return {
    tonight: [
      row("play", "Start a new game", "Pick who's playing, the buy-in and the blinds", "/games/create"),
      row("flask", "Test games", "Try things on a practice table. It never counts", "/admin/test-games"),
      row("shotclock", "Leftover games", "Games nobody ended. Finish them or throw them away", "/admin/live-games"),
    ],
    people: [
      row("players", "People", "Who's in the group, who's asking to be, and its link", "/admin/people"),
      row("guest", "Add a player", "Put a new face at the table", "/players/new"),
      row("mail", "Invites", "Send a player their own link into the app", "/admin/invites"),
      row("shield", "Co-hosts", "Choose who else can run the game", "/admin/roles"),
      row("dates", "Attendance", "Who hasn't played lately, and the best night of the week", "/admin/attendance"),
      row("shuffle", "Merge names", "Join up a name that's been spelt two ways", "/admin/merge"),
      ...(owner
        ? [
            row("eye", "Who's about", "Who hasn't opened the app lately", "/admin/visits"),
            row("codes", "Starting codes", "Let somebody start a group of their own", "/admin/starters"),
          ]
        : []),
    ],
    nights: [
      row("lock", "Locking in nights", "How many people it takes, and how far ahead", "/admin/auto-confirm"),
      row("undo", "Restore games", "Bring back a game that was deleted", "/admin/restore"),
    ],
    group: [row("fix", "Group settings", "Who holds the money, where you play, and which nights", "/admin/group")],
    safe: [row("download", "Export everything", "Games, players, payments, polls, notes, bets, feedback and logs, in one zip file", "/api/admin/export", { download: true })],
  };
}

/** The boxes before anything's been looked up, so there's never an empty page. */
export function HostHomeWaiting({ owner }: { owner: boolean }) {
  const b = boxes(owner);
  const box = (id: string, title: string, icon: string, object: string, line: string, jobs: Job[]): Box => ({ id, title, icon, object, line, jobs, tone: "plain" });
  return (
    <HostCabinet
      boxes={[
        box("tonight", "Tonight", "tonight", "cards", "Start a game", b.tonight),
        box("money", "Money", "money", "piggy", "Who owes what", []),
        box("people", "People", "players", "key", "Players, invites", b.people),
        box("nights", "Nights", "nights", "calendar", "Dates, votes", b.nights),
        box("group", "Your group", "group", "plaque", "Name and place", b.group),
        box("safe", "Safe keeping", "safe", "lock", "Alerts, backups", b.safe),
      ]}
    >
      <p className="text-[17px] text-[#C9C4B8]" role="status">Checking what&apos;s waiting for you...</p>
    </HostCabinet>
  );
}

export async function HostHome({ sb, groupId, owner }: { sb: SupabaseClient; groupId: string; owner: boolean }) {
  const [money, live, tile, alerts, cron, asking, messages] = await Promise.all([
    loadMoney(sb),
    fetchActiveLiveGame(sb).catch(() => undefined),
    loadNextPollTile(groupId),
    loadAdminAlertsStatus(groupId),
    owner ? loadCronRuns(sb) : null,
    askingToJoin(groupId).catch(() => []),
    owner ? newMessages(sb).catch(() => 0) : 0,
  ]);
  const tonight = live === null ? await loadTonight(sb) : null;
  const plan = tonight === "error" ? null : tonight;
  const job = boxes(owner);

  const owed = money && money.inPence > 0 ? formatMoneyPence(money.inPence) : null;
  const toPay = money && money.outPence > 0 ? formatMoneyPence(money.outPence) : null;
  const askingLine = asking.length === 1 ? `Somebody wants to join as ${asking[0].name}` : `${asking.length} people want to join`;

  const failed = Array.isArray(cron) ? CRON_JOBS.filter(({ job: name }) => cron.some((r) => r.job === name && !r.ok)).length : 0;
  const safeLine: [string, RowTone] = !owner
    ? [alerts ? `Alerts: ${alerts.onCount} of ${alerts.totalCount}` : "Alerts, backups", "plain"]
    : failed > 0 ? [`${many(failed, "job")} failed`, "wait"]
    : Array.isArray(cron) && cron.length > 0 ? ["All working", "go"]
    : ["Alerts, backups", "plain"];

  const all: Box[] = [
    {
      id: "tonight", title: "Tonight", icon: "tonight", object: "cards",
      ...(live ? { line: "Game on now", tone: "go" as const } : plan ? { line: `${plan.inCount} in tonight`, tone: "go" as const } : { line: "Start a game", tone: "plain" as const }),
      jobs: live ? [row("play", "Tonight's game", "Open the live table", `/games/${live.id}`, { end: "On now" }), ...job.tonight] : job.tonight,
    },
    {
      id: "money", title: "Money", icon: "money", object: "piggy",
      line: !money ? "Couldn't load" : money.people > 0 ? `${many(money.people, "person", "people")} to settle` : "All settled",
      tone: money?.people === 0 ? "go" : "wait",
      jobs: [
        row("wallet", !money || money.hosts ? "Who owes you" : "Who owes", owed && money ? many(money.inCount, "player") : "With one tap when they've paid", "/admin/owed", money ? { end: owed ?? "Nobody", tone: owed ? "wait" : "plain" } : {}),
        row("trophy", "Pay winners", toPay && money ? many(money.outCount, "player") : "Everyone you owe, and how to pay them", "/admin/payouts", money ? { end: toPay ?? "All paid", tone: toPay ? "wait" : "plain" } : {}),
      ],
    },
    {
      id: "people", title: "People", icon: "players", object: "key",
      line: asking.length > 0 ? `${asking.length} asking to join` : "Players, invites",
      tone: asking.length > 0 ? "wait" : "plain",
      jobs: asking.length > 0 ? [{ ...job.people[0], end: `${asking.length} asking`, tone: "wait" }, ...job.people.slice(1)] : job.people,
    },
    {
      id: "nights", title: "Nights", icon: "nights", object: "calendar",
      ...(tile === "error" ? { line: "Couldn't load", tone: "wait" as const } : !tile ? { line: "No dates yet", tone: "plain" as const } : tile.confirmed ? { line: `${fmtDate(tile.date)} is on`, tone: "go" as const } : { line: `${tile.yes} in, ${fmtDate(tile.date)}`, tone: "plain" as const }),
      jobs: [
        row(
          "polls",
          "Dates and votes",
          tile === "error" ? "The next night couldn't load. Refresh to try again" : tile ? `${tile.confirmed ? "Locked in" : "Next up"}: ${fmtDate(tile.date)}. ${tile.yes} yes, needs ${tile.min}` : "No upcoming date on the calendar yet",
          "/games/poll",
        ),
        ...job.nights,
      ],
    },
    {
      id: "group", title: "Your group", icon: "group", object: "plaque",
      line: messages > 0 ? many(messages, "new message") : "Name and place",
      tone: messages > 0 ? "wait" : "plain",
      jobs: owner ? [...job.group, row("message", "Feedback", "What players have sent you, and who from", "/admin/feedback", messages > 0 ? { end: `${messages} new`, tone: "wait" } : {})] : job.group,
    },
    {
      id: "safe", title: "Safe keeping", icon: "safe", object: "lock", line: safeLine[0], tone: safeLine[1],
      jobs: [
        ...job.safe,
        row("bell", "Alerts", "Who has them on", "", { instead: <Alerts status={alerts} /> }),
        ...(owner ? [row("health", "Automatic jobs", "When each one last ran", "", { instead: <Jobs runs={cron} /> })] : []),
      ],
    },
  ];

  const waiting = [
    owed && money && { icon: "wallet", title: `${many(money.inCount, "player")} ${money.inCount === 1 ? "owes" : "owe"} ${money.hosts ? "you " : ""}${owed}`, detail: "Mark it paid or send a reminder", href: "/admin/owed" },
    toPay && money && { icon: "trophy", title: `${many(money.outCount, "winner")} to pay, ${toPay}`, detail: "See who, and pay them", href: "/admin/payouts" },
    asking.length > 0 && { icon: "players", title: askingLine, detail: "Say yes or no", href: "/admin/people" },
    messages > 0 && { icon: "message", title: `${many(messages, "new message")} from players`, detail: "Read it, and say what you'll do", href: "/admin/feedback" },
  ].filter((w) => !!w);

  return (
    <HostCabinet boxes={all}>
      {plan && (
        <div className="pb-4">
          <h2 className="text-[19px] font-bold leading-tight">
            Tonight, {formatIsoDateShort(plan.date)}{plan.time ? `, ${plan.time}` : ""}
          </h2>
          <p className="mt-1 text-[17px] text-[#C9C4B8]">
            <b className="text-[#7DFF62]">{plan.inCount} in</b>, {plan.unansweredCount} haven&apos;t answered
          </p>
          {plan.inNames.length > 0 && (
            <div className="mt-3 flex items-center -space-x-2">
              {plan.inNames.slice(0, 4).map((name) => (
                <PlayerAvatar key={name} name={name} size={40} className="rounded-full border-2 border-[#070909]" />
              ))}
              {plan.inNames.length > 4 && <span className="!ml-2 text-[15px] font-semibold text-[#C9C4B8]">and {plan.inNames.length - 4} more</span>}
            </div>
          )}
        </div>
      )}
      {(live === undefined || tonight === "error") && <p className="pb-4 text-[15px] text-[#FF9F2E]">Couldn&apos;t check for a game. Refresh to try again.</p>}
      {live ? (
        <Link href={`/games/${live.id}`} className={`${GO} w-full`}><Play size={18} aria-hidden="true" /> Go to the live table</Link>
      ) : plan ? (
        <Link href={`/games/create?${new URLSearchParams(plan.inNames.map((n) => ["players", n]))}`} className={`${GO} w-full`}><Play size={18} aria-hidden="true" /> Start with these players</Link>
      ) : (
        <Link href="/games/create" className={`${GO} w-full`}><Plus size={18} aria-hidden="true" /> Start a new game</Link>
      )}
      <div className="pt-6">
        <Heading>{waiting.length > 0 ? "Waiting for you" : "Nothing is waiting"}</Heading>
        {waiting.map((w) => (
          <Row key={w.href} {...w} title={<span className="text-[#FF9F2E]">{w.title}</span>} />
        ))}
        {waiting.length === 0 && <p className="text-[15px] leading-snug text-[#C9C4B8]">{money ? "Everyone has paid, and nobody is asking to join." : "Nobody is asking to join."}</p>}
        {!money && <p className="pt-2 text-[15px] text-[#FF9F2E]">The money couldn&apos;t load. Refresh to try again.</p>}
      </div>
    </HostCabinet>
  );
}

// X = anybody reachable by push, on the phone app or in a browser; Y = everybody who's been in. See loadAdminAlertsStatus.
function Alerts({ status }: { status: Awaited<ReturnType<typeof loadAdminAlertsStatus>> }) {
  if (!status) return <p className="py-4 text-[15px] text-[#C9C4B8]">The alerts couldn&apos;t load. Refresh to try again.</p>;
  return (
    <Fold icon="bell" title="Alerts" detail={`On for ${status.onCount} of ${many(status.totalCount, "player")}`}>
      {status.users.length === 0 && <p className="text-[15px] text-[#C9C4B8]">No accounts yet.</p>}
      <ul>
        {status.users.map((u) => (
          <li key={u.userId} className="flex min-h-9 items-center justify-between gap-3 text-[17px]">
            <span className="min-w-0 truncate">{u.name}</span>
            <span className={`text-[15px] font-semibold ${u.on ? "text-[#7DFF62]" : "text-[#C9C4B8]"}`}>{u.on ? "On" : "Off"}</span>
          </li>
        ))}
      </ul>
    </Fold>
  );
}

function Jobs({ runs }: { runs: CronRunRow[] | null | "missing" }) {
  if (!Array.isArray(runs)) return <p className="py-4 text-[15px] text-[#C9C4B8]">{runs === "missing" ? "Automatic jobs aren't being tracked yet." : "The automatic jobs couldn't load. Refresh to try again."}</p>;
  const byJob = new Map(runs.map((r) => [r.job, r]));
  return (
    <Fold icon="health" title="Automatic jobs" detail="When each one last ran">
      <ul className="space-y-3">
        {CRON_JOBS.map(({ job, label }) => {
          const run = byJob.get(job);
          return (
            <li key={job} className="break-words">
              <p className="text-[17px] font-semibold">{label}</p>
              <p className={`text-[15px] leading-snug ${run && !run.ok ? "text-[#FF9F2E]" : "text-[#C9C4B8]"}`}>
                {!run ? "Never run yet" : run.ok ? <>Last run <b className="text-[#7DFF62]">worked</b>, {clockTime(run.last_run_at)}</> : `Last run failed, ${clockTime(run.last_run_at)}${run.error ? `: ${run.error.slice(0, 140)}` : ""}`}
              </p>
            </li>
          );
        })}
      </ul>
    </Fold>
  );
}
