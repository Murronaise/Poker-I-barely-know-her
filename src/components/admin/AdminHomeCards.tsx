// Server-rendered "at a glance" cards for the admin home. Each card is an
// async component wrapped in <Suspense> by the page, and catches its own
// query failure so one bad query shows "Couldn't load" in that card only.

import Link from "next/link";
import {
  ArrowDownLeft,
  ArrowUpRight,
  Banknote,
  Bell,
  CalendarDays,
  ChevronRight,
  HandCoins,
  Play,
  Plus,
  Timer,
  type LucideIcon,
} from "lucide-react";
import type { SupabaseClient } from "@supabase/supabase-js";
import { loadLedger } from "@/lib/ledger";
import { fetchEffectiveGames } from "@/lib/game-store";
import { formatMoneyPence } from "@/lib/money";
import { fetchPendingClaims } from "@/lib/payment-claims";
import { fetchActiveLiveGame } from "@/lib/live-games-active";
import { tallyPoll, suggestWinner, type Poll, type PollOption, type Rsvp } from "@/lib/polls";
import { createSupabaseServiceClient } from "@/lib/supabase/service";
import PendingPaymentClaims, { type PendingClaimView } from "@/components/PendingPaymentClaims";
import AlertsStatusCard, { type AlertsPlayerView } from "@/components/admin/AlertsStatusCard";
import { Skeleton } from "@/components/Skeleton";

const CARD =
  "rounded-2xl p-4 bg-white/5 backdrop-blur-xl border border-white/10 flex flex-col gap-3 min-w-0";

function CardShell({
  title,
  icon: Icon,
  tone,
  href,
  linkLabel,
  children,
}: {
  title: string;
  icon: LucideIcon;
  tone: string;
  href?: string;
  linkLabel?: string;
  children: React.ReactNode;
}) {
  return (
    <section className={`${CARD} animate-fade-up`}>
      <div className="flex items-center gap-2.5">
        <span className={`p-2 rounded-xl border shrink-0 ${tone}`}>
          <Icon size={18} aria-hidden="true" />
        </span>
        <h2 className="text-[11px] font-black tracking-widest uppercase text-white/50 flex-1">
          {title}
        </h2>
        {href && (
          <Link
            href={href}
            className="inline-flex items-center gap-0.5 min-h-11 px-1 text-xs font-bold uppercase tracking-wide text-white/60 hover:text-[#39FF14] transition-colors"
          >
            {linkLabel}
            <ChevronRight size={14} aria-hidden="true" />
          </Link>
        )}
      </div>
      {children}
    </section>
  );
}

function CardError({ title, icon, tone }: { title: string; icon: LucideIcon; tone: string }) {
  return (
    <CardShell title={title} icon={icon} tone={tone}>
      <p className="text-sm text-white/50">Couldn&apos;t load. Refresh to try again.</p>
    </CardShell>
  );
}

export function CardSkeleton({ className = "" }: { className?: string }) {
  return (
    <div
      role="status"
      aria-busy="true"
      aria-label="Loading"
      className={`${CARD} ${className}`}
    >
      <Skeleton className="h-8 w-40" />
      <Skeleton className="h-6 w-2/3" />
      <Skeleton className="h-4 w-full" />
    </div>
  );
}

// ---- Money ------------------------------------------------------------------

async function loadMoney(sb: SupabaseClient) {
  try {
    const games = await fetchEffectiveGames(sb, true);
    const ledger = await loadLedger(sb, games);
    let owedToYou = 0;
    let youOwe = 0;
    let owedCount = 0;
    let oweCount = 0;
    ledger.forEach((e) => {
      if (e.outstandingPence < 0) {
        owedToYou += -e.outstandingPence;
        owedCount += 1;
      } else if (e.outstandingPence > 0) {
        youOwe += e.outstandingPence;
        oweCount += 1;
      }
    });
    return { owedToYou, youOwe, owedCount, oweCount };
  } catch {
    return null;
  }
}

export async function MoneyCard({ sb }: { sb: SupabaseClient }) {
  const tone = "text-blue-300 bg-blue-500/10 border-blue-400/25";
  const m = await loadMoney(sb);
  if (!m) return <CardError title="Money" icon={Banknote} tone={tone} />;
  const { owedToYou, youOwe, owedCount, oweCount } = m;
  return (
    <CardShell title="Money" icon={Banknote} tone={tone} href="/admin/payouts" linkLabel="Payouts">
      {owedToYou === 0 && youOwe === 0 ? (
        <p className="text-sm text-white/50">All square. Nobody owes anything.</p>
      ) : (
        <div className="grid grid-cols-2 gap-3">
          <div>
            <p className="flex items-center gap-1 text-[10px] font-bold tracking-widest uppercase text-white/40">
              <ArrowDownLeft size={12} className="text-[#39FF14]" aria-hidden="true" />
              They owe you
            </p>
            <p className="text-xl font-black text-[#39FF14] tabular-nums">
              {formatMoneyPence(owedToYou)}
            </p>
            <p className="text-xs text-white/40">
              {owedCount} player{owedCount === 1 ? "" : "s"}
            </p>
          </div>
          <div>
            <p className="flex items-center gap-1 text-[10px] font-bold tracking-widest uppercase text-white/40">
              <ArrowUpRight size={12} className="text-red-400" aria-hidden="true" />
              You owe
            </p>
            <p className="text-xl font-black text-red-400 tabular-nums">
              {formatMoneyPence(youOwe)}
            </p>
            <p className="text-xs text-white/40">
              {oweCount} player{oweCount === 1 ? "" : "s"}
            </p>
          </div>
        </div>
      )}
    </CardShell>
  );
}

// ---- Payment claims -----------------------------------------------------------

async function loadClaims(sb: SupabaseClient): Promise<PendingClaimView[] | null> {
  try {
    const pending = await fetchPendingClaims(sb);
    if (pending.length === 0) return [];
    const games = await fetchEffectiveGames(sb, true);
    const byId = new Map(games.map((g) => [g.id, g]));
    return pending.map((c) => {
      const g = byId.get(c.gameId);
      return { ...c, gameLabel: g ? `${g.date} · ${g.location}` : `Game ${c.gameId}` };
    });
  } catch {
    return null;
  }
}

export async function ClaimsSection({ sb }: { sb: SupabaseClient }) {
  const views = await loadClaims(sb);
  if (!views) {
    return (
      <div className="mb-8">
        <CardError
          title="Payments to confirm"
          icon={HandCoins}
          tone="text-amber-300 bg-amber-400/10 border-amber-400/25"
        />
      </div>
    );
  }
  return <PendingPaymentClaims claims={views} />;
}

// ---- Game alerts (F1) -----------------------------------------------------------
//
// X = distinct user_id with at least one row in web_push_subscriptions.
// Y = total row count of `users` (an account, not the player roster — only
// someone with an actual account can hold a push subscription).
//
// `sb` (the cookie-bound admin session) can read every `users` row under its
// own RLS ("select own or admin"), but web_push_subscriptions only grants
// SELECT on a user's own row — there is no admin-read-all policy for it (see
// supabase/migrations/create_web_push_subscriptions.sql), so reading every
// subscription needs the service-role client, same as the reminder sender
// (src/lib/web-push.ts). This is read-only and touches no other table.

type AlertsStatus = { onCount: number; totalCount: number; players: AlertsPlayerView[] };

async function loadAlertsStatus(sb: SupabaseClient): Promise<AlertsStatus | null> {
  try {
    const { data: users, error: usersErr } = await sb
      .from("users")
      .select("user_id, player_name")
      .order("player_name", { ascending: true });
    if (usersErr) return null;
    const rows = (users ?? []) as { user_id: string; player_name: string }[];

    const service = createSupabaseServiceClient();
    const { data: subs, error: subsErr } = await service
      .from("web_push_subscriptions")
      .select("user_id");
    if (subsErr) return null;
    const onIds = new Set((subs ?? []).map((s) => (s as { user_id: string }).user_id));

    const players: AlertsPlayerView[] = rows.map((u) => ({
      name: u.player_name,
      on: onIds.has(u.user_id),
    }));
    return { onCount: onIds.size, totalCount: rows.length, players };
  } catch {
    return null;
  }
}

export async function AlertsSection({ sb }: { sb: SupabaseClient }) {
  const status = await loadAlertsStatus(sb);
  if (!status) {
    return (
      <div className="mb-8">
        <CardError
          title="Alerts"
          icon={Bell}
          tone="text-[#39FF14] bg-[#39FF14]/10 border-[#39FF14]/25"
        />
      </div>
    );
  }
  return <AlertsStatusCard onCount={status.onCount} totalCount={status.totalCount} players={status.players} />;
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
// instead of the usual CardError, and never crash the admin page over it.
//
// Read via the service-role client: RLS on `cron_runs` is admin-read-only
// at the DB level, and this mirrors AlertsSection's reasoning above for an
// admin-only read that the cookie-bound client has no special access to.

const CRON_JOBS: { job: string; label: string }[] = [
  { job: "poll-housekeeping", label: "Auto-confirm & reminders" },
  { job: "settlement-reminders", label: "Settlement reminders" },
  { job: "weekly-backup", label: "Weekly backup" },
];

type CronRunRow = { job: string; last_run_at: string; ok: boolean; error: string | null };

async function loadCronRuns(): Promise<CronRunRow[] | null | "missing"> {
  try {
    const service = createSupabaseServiceClient();
    const { data, error } = await service.from("cron_runs").select("job, last_run_at, ok, error");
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

/** "2026-12-13T08:00:03Z" → "08:00", read in UK local time. */
function formatLondonTime(iso: string): string {
  return new Intl.DateTimeFormat("en-GB", {
    timeZone: "Europe/London",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).format(new Date(iso));
}

export async function CronStatusSection() {
  const title = "Scheduled Jobs";
  const tone = "text-cyan-400 bg-cyan-400/10 border-cyan-400/25";
  const rows = await loadCronRuns();

  if (rows === null) {
    return (
      <div className="mb-8">
        <CardError title={title} icon={Timer} tone={tone} />
      </div>
    );
  }

  if (rows === "missing") {
    return (
      <div className="mb-8">
        <CardShell title={title} icon={Timer} tone={tone}>
          <p className="text-sm text-white/50">Not yet tracked — run-history migration is pending.</p>
        </CardShell>
      </div>
    );
  }

  const byJob = new Map(rows.map((r) => [r.job, r]));
  return (
    <div className="mb-8">
      <CardShell title={title} icon={Timer} tone={tone}>
        <div className="flex flex-col gap-2">
          {CRON_JOBS.map(({ job, label }) => {
            const row = byJob.get(job);
            return (
              <p key={job} className="text-sm break-words">
                <span className="font-black tracking-wide uppercase text-[11px] text-white/50">
                  {label}
                </span>
                <br />
                {!row ? (
                  <span className="text-white/50">Never run yet.</span>
                ) : row.ok ? (
                  <span className="text-white/70">
                    Last run: <span className="text-[#39FF14] font-bold">OK</span>,{" "}
                    {formatLondonTime(row.last_run_at)}
                  </span>
                ) : (
                  <span className="text-amber-400">
                    Last run: <span className="font-bold">FAILED</span>, {formatLondonTime(row.last_run_at)}
                    {row.error ? ` — ${row.error.slice(0, 140)}` : ""}
                  </span>
                )}
              </p>
            );
          })}
        </div>
      </CardShell>
    </div>
  );
}

// ---- Poll ---------------------------------------------------------------------

function fmtDate(iso: string): string {
  const d = new Date(`${iso}T12:00:00`);
  return d.toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short" });
}

type PollSummary = {
  id: string;
  weekend: string;
  confirmedDate: string | null;
  leadDate: string | null;
  yes: number;
  minPlayers: number;
};

async function loadPoll(sb: SupabaseClient): Promise<PollSummary | null | "error"> {
  try {
    const since = new Date(Date.now() - 3 * 86_400_000).toISOString().slice(0, 10);
    const { data: poll, error } = await sb
      .from("polls")
      .select("*")
      .in("status", ["open", "confirmed"])
      .gte("weekend_start_date", since)
      .order("weekend_start_date", { ascending: true })
      .limit(1)
      .maybeSingle();
    if (error) return "error";
    if (!poll) return null;
    const [opts, rsvps] = await Promise.all([
      sb.from("poll_options").select("*").eq("poll_id", poll.id),
      sb.from("rsvps").select("*").eq("poll_id", poll.id),
    ]);
    if (opts.error || rsvps.error) return "error";
    const full = {
      ...(poll as Poll),
      options: (opts.data ?? []) as PollOption[],
      rsvps: (rsvps.data ?? []) as Rsvp[],
    };
    const tallies = tallyPoll(full);
    const confirmed =
      full.status === "confirmed"
        ? full.options.find((o) => o.id === full.confirmed_option_id) ?? null
        : null;
    const lead = confirmed ?? suggestWinner(full);
    return {
      id: full.id,
      weekend: full.weekend_start_date,
      confirmedDate: confirmed?.game_date ?? null,
      leadDate: lead?.game_date ?? null,
      yes: lead ? tallies.get(lead.id)?.yes ?? 0 : 0,
      minPlayers: full.min_players,
    };
  } catch {
    return "error";
  }
}

export async function PollCard({ sb }: { sb: SupabaseClient }) {
  const title = "Poll";
  const tone = "text-cyan-400 bg-cyan-400/10 border-cyan-400/25";
  const p = await loadPoll(sb);
  if (p === "error") return <CardError title={title} icon={CalendarDays} tone={tone} />;
  if (!p) {
    return (
      <CardShell title={title} icon={CalendarDays} tone={tone} href="/games/poll/new" linkLabel="New poll">
        <p className="text-sm text-white/50">No open poll. Start one to find a date.</p>
      </CardShell>
    );
  }
  return (
    <CardShell title={title} icon={CalendarDays} tone={tone} href={`/games/poll/${p.id}`} linkLabel="Open">
      <div>
        <p className="text-lg font-black text-white">
          {p.confirmedDate ? `Confirmed: ${fmtDate(p.confirmedDate)}` : "Voting open"}
        </p>
        <p className="text-sm text-white/50">Weekend of {fmtDate(p.weekend)}</p>
      </div>
      <p className="text-sm text-white/70">
        <span className="font-black text-[#39FF14] tabular-nums">{p.yes}</span> yes
        {!p.confirmedDate && p.leadDate ? ` for ${fmtDate(p.leadDate)}` : ""}
        <span className="text-white/40"> · need {p.minPlayers}</span>
      </p>
    </CardShell>
  );
}

// ---- Live / next game -----------------------------------------------------------

export async function GameCard({ sb }: { sb: SupabaseClient }) {
  const title = "Game";
  const tone = "text-[#39FF14] bg-[#39FF14]/10 border-[#39FF14]/25";
  const live = await fetchActiveLiveGame(sb).catch(() => undefined);
  if (live === undefined) return <CardError title={title} icon={Play} tone={tone} />;
  const btn =
    "inline-flex items-center justify-center gap-2 min-h-11 rounded-xl px-4 font-black uppercase tracking-wide text-sm bg-[#39FF14] text-black hover:shadow-[0_0_20px_rgba(57,255,20,0.4)] transition-shadow";
  if (live) {
    return (
      <CardShell title={title} icon={Play} tone={tone}>
        <p className="text-lg font-black text-white flex items-center gap-2">
          <span className="size-2 rounded-full bg-[#39FF14] animate-pulse" aria-hidden="true" />
          Game in progress
        </p>
        <Link href={`/games/${live.id}`} className={btn}>
          <Play size={16} aria-hidden="true" /> Open live table
        </Link>
      </CardShell>
    );
  }
  return (
    <CardShell title={title} icon={Plus} tone={tone}>
      <p className="text-sm text-white/50">No game running right now.</p>
      <Link href="/games/create" className={btn}>
        <Plus size={16} aria-hidden="true" /> Start new game
      </Link>
    </CardShell>
  );
}
