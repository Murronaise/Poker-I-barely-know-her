import Link from "next/link";
import { redirect } from "next/navigation";
import { CalendarDays, Moon, TrendingUp, UserX, Users } from "lucide-react";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { isAdminDb } from "@/lib/auth";
import { getSharedData } from "@/lib/shared-data";
import { aliasMapFromPairs, canonicalisePlayerName } from "@/lib/player-aliases";
import { formatGameDate, todayUk } from "@/lib/format";
import {
  attendanceSummary,
  monthlyTrend,
  playerAbsences,
  weekdayTurnout,
} from "@/lib/attendance-analytics";
import BackLink from "@/components/BackLink";

// Admin attendance analytics (roadmap M4): who has drifted away, which night
// of the week works best, and whether turnout is rising or falling. All of it
// is worked out from the games the app already stores (names merged), so
// there's no new table. Admin-only, checked on the server like every Admin page.

export const dynamic = "force-dynamic";

const WEEK_CHOICES = [4, 6, 8, 12] as const;
const DEFAULT_WEEKS = 6;

function ukTodayKey(): string {
  const d = todayUk();
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export default async function AdminAttendancePage({
  searchParams,
}: {
  searchParams: Promise<{ weeks?: string }>;
}) {
  const sb = await createSupabaseServerClient();
  const { data: { user } } = await sb.auth.getUser();
  if (!(await isAdminDb(sb, user?.email))) redirect("/");

  const { weeks: weeksParam } = await searchParams;
  const parsed = Number(weeksParam);
  const weeks = (WEEK_CHOICES as readonly number[]).includes(parsed) ? parsed : DEFAULT_WEEKS;

  const shared = await getSharedData();
  const aliases = aliasMapFromPairs(shared.aliasPairs);
  const games = shared.statGames;
  const todayKey = ukTodayKey();

  // Roster: everyone with an account or on the players list, plus anyone who
  // has played — each name resolved to its merged form so a typo doesn't show
  // up as a second person.
  const roster = [
    ...shared.allPlayerNames,
    ...shared.directory.map((d) => d.playerName),
  ].map((n) => canonicalisePlayerName(n, aliases));

  const absences = playerAbsences(games, roster, todayKey);
  const away = absences.filter((a) => a.weeksAgo !== null && a.weeksAgo >= weeks);
  const neverPlayed = absences.filter((a) => a.weeksAgo === null);
  const activeCount = absences.filter((a) => a.weeksAgo !== null && a.weeksAgo < weeks).length;

  const summary = attendanceSummary(games);
  const days = weekdayTurnout(games);
  const maxDayGames = Math.max(1, ...days.map((d) => d.games));
  const played = days.filter((d) => d.games > 0);
  const busiest = played.length ? played.reduce((a, b) => (b.games > a.games ? b : a)) : null;
  const trend = monthlyTrend(games, todayKey, 12);
  const maxAvg = Math.max(1, ...trend.map((t) => t.avgPlayers ?? 0));

  return (
    <main className="relative flex-1 md:min-h-0 md:overflow-auto bg-[radial-gradient(circle_at_top,_rgba(34,211,238,0.07)_0%,_rgba(14,17,23,1)_60%)] text-[#FAFAFA] px-4 md:px-6 xl:px-12 py-5">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 h-64 bg-[linear-gradient(rgba(34,211,238,0.05)_1px,transparent_1px),linear-gradient(90deg,rgba(34,211,238,0.05)_1px,transparent_1px)] bg-[size:28px_28px] [mask-image:linear-gradient(to_bottom,black,transparent)]"
      />
      <div className="relative max-w-5xl mx-auto">
        <BackLink fallbackHref="/admin" fallbackLabel="Admin" direct className="mb-6" />

        <header className="mb-6">
          <span className="inline-flex items-center gap-2 rounded-md border border-cyan-400/30 bg-cyan-400/10 px-2 py-1 font-mono text-[10px] font-bold uppercase tracking-[0.2em] text-cyan-300">
            <span className="size-1.5 rounded-full bg-cyan-400 shadow-[0_0_6px_rgba(34,211,238,0.9)]" aria-hidden="true" />
            Admin · Attendance analytics
          </span>
          <div className="mt-3 flex items-center gap-3">
            <div className="p-2.5 rounded-xl border shrink-0 bg-cyan-400/10 border-cyan-400/25">
              <CalendarDays className="text-cyan-400" size={22} aria-hidden="true" />
            </div>
            <h1 className="text-2xl md:text-4xl font-black tracking-tight uppercase leading-none">Attendance</h1>
          </div>
          <p className="text-white/60 text-base mt-3">
            Who&apos;s drifted away, which night works best, and how turnout is moving.
          </p>
        </header>

        <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mb-6">
          <Stat
            icon={CalendarDays}
            label="Games"
            value={summary.games.toLocaleString()}
            accent="text-cyan-400"
            tone="border-cyan-400/20 bg-cyan-400/5"
          />
          <Stat
            icon={Users}
            label="Avg players"
            value={summary.avgPlayers ? summary.avgPlayers.toFixed(1) : "—"}
            accent="text-white/80"
            tone="border-white/10 bg-white/5"
          />
          <Stat
            icon={Moon}
            label="Best night"
            value={busiest ? busiest.label : "—"}
            accent="text-white/80"
            tone="border-white/10 bg-white/5"
          />
          <Stat
            icon={UserX}
            label={`Away ${weeks}+ wks`}
            value={away.length.toLocaleString()}
            accent={away.length > 0 ? "text-amber-400" : "text-[#39FF14]"}
            tone={away.length > 0 ? "border-amber-400/25 bg-amber-400/5" : "border-white/10 bg-white/5"}
          />
        </div>

        {/* ---- Who hasn't played in N weeks ---- */}
        <section className="bg-white/5 backdrop-blur-xl border border-white/10 rounded-2xl overflow-hidden mb-6">
          <div className="px-4 py-2.5 border-b border-white/10 bg-black/30 flex flex-wrap items-center justify-between gap-3">
            <h2 className="font-mono text-[11px] font-bold uppercase tracking-[0.2em] text-white/55">
              Hasn&apos;t played in {weeks}+ weeks
              {away.length > 0 && (
                <span className="ml-2 inline-flex items-center rounded-md border border-amber-400/30 bg-amber-400/10 px-2 py-0.5 tabular-nums tracking-normal text-amber-300">
                  {away.length}
                </span>
              )}
            </h2>
            <div className="flex gap-1.5" role="group" aria-label="Weeks without a game">
              {WEEK_CHOICES.map((w) => (
                <Link
                  key={w}
                  href={`/admin/attendance?weeks=${w}`}
                  replace
                  scroll={false}
                  aria-current={w === weeks ? "true" : undefined}
                  className={`min-h-11 min-w-11 inline-flex items-center justify-center px-3 rounded-lg border font-mono text-xs font-bold uppercase tabular-nums transition-colors ${
                    w === weeks
                      ? "bg-cyan-400/10 border-cyan-400/50 text-cyan-300 shadow-[0_0_14px_rgba(34,211,238,0.15)]"
                      : "bg-white/5 border-white/10 text-white/60 hover:text-white hover:border-white/25"
                  }`}
                >
                  {w}w
                </Link>
              ))}
            </div>
          </div>
          {away.length === 0 ? (
            <div className="px-4 py-8 text-center">
              <p className="inline-flex items-center gap-2 font-mono text-xs font-bold tracking-[0.2em] uppercase text-cyan-300/80">
                <span className="size-1.5 rounded-full bg-cyan-400 shadow-[0_0_6px_rgba(34,211,238,0.9)]" aria-hidden="true" />
                All clear · nobody away
              </p>
              <p className="text-sm text-white/60 mt-2">
                Nobody has been away {weeks}+ weeks. {activeCount} {activeCount === 1 ? "player has" : "players have"} played recently.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-white/5">
              {away.map((a) => (
                <div key={a.name} className="relative flex items-center gap-3 px-4 py-3">
                  <span aria-hidden="true" className="absolute inset-y-3 left-0 w-0.5 rounded-full bg-amber-400/70" />
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-bold text-white truncate">{a.name}</p>
                    <p className="font-mono text-[11px] tabular-nums text-white/55">
                      <span className="uppercase tracking-widest text-white/50">Last played</span>{" "}
                      {formatGameDate(a.lastPlayedKey)} · {a.gamesPlayed} {a.gamesPlayed === 1 ? "game" : "games"} total
                    </p>
                  </div>
                  <span className="shrink-0 rounded-md border border-amber-400/30 bg-amber-400/10 px-2 py-1 font-mono text-xs font-bold tabular-nums text-amber-300">
                    {a.weeksAgo} wks
                  </span>
                </div>
              ))}
            </div>
          )}
          {neverPlayed.length > 0 && (
            <p className="text-xs text-white/60 px-4 py-3 border-t border-white/10 bg-black/20">
              <span className="font-mono text-[10px] font-bold uppercase tracking-[0.2em] text-white/50">Never played</span>{" "}
              {neverPlayed.map((p) => p.name).join(", ")}
            </p>
          )}
        </section>

        {/* ---- Turnout by weekday ---- */}
        <section className="bg-white/5 backdrop-blur-xl border border-white/10 rounded-2xl overflow-hidden mb-6">
          <div className="flex items-center justify-between gap-3 border-b border-white/10 bg-black/30 px-4 py-2.5">
            <h2 className="font-mono text-[11px] font-bold uppercase tracking-[0.2em] text-white/55">
              Turnout by day of the week
            </h2>
            {busiest && (
              <span className="inline-flex items-center gap-1.5 rounded-md border border-cyan-400/30 bg-cyan-400/10 px-2 py-0.5 font-mono text-[11px] font-bold uppercase tracking-[0.1em] text-cyan-300">
                Peak · {busiest.short}
              </span>
            )}
          </div>
          <div className="space-y-2.5 p-4">
            {days.map((d) => {
              const isPeak = busiest !== null && d.day === busiest.day;
              return (
                <div key={d.day} className="flex items-center gap-3">
                  <span
                    className={`w-10 font-mono text-xs font-bold uppercase tracking-wider shrink-0 ${
                      isPeak ? "text-cyan-300" : "text-white/60"
                    }`}
                  >
                    {d.short}
                  </span>
                  {/* Track with faint gridlines at each quarter of the busiest day. */}
                  <div className="flex-1 h-6 rounded-md bg-black/40 border border-white/5 overflow-hidden bg-[linear-gradient(90deg,rgba(255,255,255,0.06)_1px,transparent_1px)] bg-[size:25%_100%]">
                    <div
                      className={`h-full rounded-md ${
                        isPeak
                          ? "bg-gradient-to-r from-cyan-400/50 to-cyan-300 shadow-[0_0_12px_rgba(34,211,238,0.45)]"
                          : "bg-gradient-to-r from-cyan-400/15 to-cyan-400/45"
                      }`}
                      style={{ width: `${(d.games / maxDayGames) * 100}%` }}
                    />
                  </div>
                  <span className="w-24 text-right font-mono text-[11px] tabular-nums text-white/60 shrink-0">
                    <span className="font-black text-white">{d.games}</span> {d.games === 1 ? "game" : "games"}
                    {d.games > 0 && <span className="block text-white/55">{d.avgPlayers.toFixed(1)} avg</span>}
                  </span>
                </div>
              );
            })}
          </div>
        </section>

        {/* ---- Trend ---- */}
        <section className="bg-white/5 backdrop-blur-xl border border-white/10 rounded-2xl overflow-hidden mb-6">
          <div className="flex items-center gap-2 border-b border-white/10 bg-black/30 px-4 py-2.5">
            <TrendingUp size={13} className="text-cyan-400" aria-hidden="true" />
            <h2 className="font-mono text-[11px] font-bold uppercase tracking-[0.2em] text-white/55">
              Players per game, by month
            </h2>
          </div>
          <div className="p-4">
            {trend.length === 0 ? (
              <p className="py-6 text-center font-mono text-xs font-bold uppercase tracking-[0.2em] text-white/55">
                No games yet
              </p>
            ) : (
              <>
                <div className="flex items-end gap-1.5 h-36 border-b border-cyan-400/20">
                  {trend.map((t) => (
                    <div key={t.key} className="flex-1 min-w-0 h-full flex flex-col justify-end items-center gap-1">
                      <span className="font-mono text-[10px] font-bold tabular-nums text-white/70">
                        {t.avgPlayers !== null ? t.avgPlayers.toFixed(1) : ""}
                      </span>
                      {t.avgPlayers !== null ? (
                        <div
                          className="w-full max-w-8 rounded-t-md bg-gradient-to-t from-cyan-400/20 to-cyan-300 shadow-[0_0_10px_rgba(34,211,238,0.25)]"
                          style={{ height: `${Math.max(6, (t.avgPlayers / maxAvg) * 100)}px` }}
                        />
                      ) : (
                        <div className="w-full max-w-8 h-0.5 rounded bg-white/15" />
                      )}
                    </div>
                  ))}
                </div>
                <div className="flex gap-1.5 mt-2">
                  {trend.map((t) => (
                    <div key={t.key} className="flex-1 min-w-0 text-center">
                      <p className="font-mono text-[10px] uppercase text-white/60 truncate">{t.label.split(" ")[0]}</p>
                      <p className="font-mono text-[10px] tabular-nums text-cyan-300/70">
                        {t.games > 0 ? `${t.games}×` : "–"}
                      </p>
                    </div>
                  ))}
                </div>
                <p className="text-xs text-white/60 mt-3">
                  Bars are the average number of players per game; the small number underneath is how many games were played that month.
                </p>
              </>
            )}
          </div>
        </section>
      </div>
    </main>
  );
}

function Stat({
  icon: Icon,
  label,
  value,
  accent,
  tone,
}: {
  icon: typeof Users;
  label: string;
  value: string;
  accent: string;
  /** Border + background tint for the readout tile. */
  tone: string;
}) {
  return (
    <div className={`rounded-xl border px-3 py-3 ${tone}`}>
      <p className="flex items-center gap-1.5 font-mono text-[10px] font-bold uppercase tracking-[0.2em] text-white/55">
        <Icon className={`${accent} shrink-0`} size={12} aria-hidden="true" />
        <span className="truncate">{label}</span>
      </p>
      <p className={`mt-1 font-mono text-xl md:text-2xl font-black tabular-nums truncate ${accent}`}>{value}</p>
    </div>
  );
}
