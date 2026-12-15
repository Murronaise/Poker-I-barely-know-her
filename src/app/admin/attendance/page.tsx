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
    <main className="flex-1 md:min-h-0 md:overflow-auto bg-[radial-gradient(circle_at_top,_rgba(57,255,20,0.05)_0%,_rgba(14,17,23,1)_60%)] text-[#FAFAFA] px-4 md:px-6 xl:px-12 py-5">
      <BackLink fallbackHref="/admin" fallbackLabel="Admin" direct className="mb-6" />

      <div className="max-w-5xl">
        <div className="flex items-center gap-3 mb-6">
          <div className="p-2.5 bg-cyan-400/10 rounded-xl border border-cyan-400/20 shrink-0">
            <CalendarDays className="text-cyan-400" size={22} aria-hidden="true" />
          </div>
          <div>
            <h1 className="text-2xl md:text-4xl font-black tracking-tight uppercase leading-none">
              Attendance
            </h1>
            <p className="text-white/50 text-base mt-2">
              Who&apos;s drifted away, which night works best, and how turnout is moving.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mb-6">
          <Stat icon={CalendarDays} label="Games" value={summary.games.toLocaleString()} accent="text-cyan-400" />
          <Stat icon={Users} label="Avg players" value={summary.avgPlayers ? summary.avgPlayers.toFixed(1) : "—"} accent="text-[#39FF14]" />
          <Stat icon={Moon} label="Best night" value={busiest ? busiest.label : "—"} accent="text-white/60" />
          <Stat
            icon={UserX}
            label={`Away ${weeks}+ wks`}
            value={away.length.toLocaleString()}
            accent={away.length > 0 ? "text-amber-400" : "text-[#39FF14]"}
          />
        </div>

        {/* ---- Who hasn't played in N weeks ---- */}
        <section className="bg-white/5 backdrop-blur-xl border border-white/10 rounded-2xl overflow-hidden mb-6">
          <div className="px-4 py-3 border-b border-white/10 bg-black/40 flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-xs font-black tracking-widest uppercase text-white/50">
              Hasn&apos;t played in {weeks}+ weeks
            </h2>
            <div className="flex gap-1.5" role="group" aria-label="Weeks without a game">
              {WEEK_CHOICES.map((w) => (
                <Link
                  key={w}
                  href={`/admin/attendance?weeks=${w}`}
                  replace
                  scroll={false}
                  aria-current={w === weeks ? "true" : undefined}
                  className={`min-h-11 min-w-11 inline-flex items-center justify-center px-3 rounded-lg border text-xs font-black tabular-nums transition-colors ${
                    w === weeks
                      ? "bg-[#39FF14]/15 border-[#39FF14]/40 text-[#39FF14]"
                      : "bg-white/5 border-white/10 text-white/60 hover:text-white hover:border-white/25"
                  }`}
                >
                  {w}w
                </Link>
              ))}
            </div>
          </div>
          {away.length === 0 ? (
            <p className="text-sm text-white/50 px-4 py-8 text-center">
              Nobody has been away {weeks}+ weeks. {activeCount} {activeCount === 1 ? "player has" : "players have"} played recently.
            </p>
          ) : (
            <div className="divide-y divide-white/5">
              {away.map((a) => (
                <div key={a.name} className="flex items-center gap-3 px-4 py-3">
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-bold text-white truncate">{a.name}</p>
                    <p className="text-xs text-white/50">
                      Last played {formatGameDate(a.lastPlayedKey)} · {a.gamesPlayed} {a.gamesPlayed === 1 ? "game" : "games"} in total
                    </p>
                  </div>
                  <span className="text-sm font-black tabular-nums text-amber-400 shrink-0">
                    {a.weeksAgo} wks ago
                  </span>
                </div>
              ))}
            </div>
          )}
          {neverPlayed.length > 0 && (
            <p className="text-xs text-white/50 px-4 py-3 border-t border-white/10 bg-black/20">
              Never played: {neverPlayed.map((p) => p.name).join(", ")}
            </p>
          )}
        </section>

        {/* ---- Turnout by weekday ---- */}
        <section className="bg-white/5 backdrop-blur-xl border border-white/10 rounded-2xl p-4 mb-6">
          <h2 className="text-xs font-black tracking-widest uppercase text-white/50 mb-4">Turnout by day of the week</h2>
          <div className="space-y-2.5">
            {days.map((d) => (
              <div key={d.day} className="flex items-center gap-3">
                <span className="w-10 text-xs font-black uppercase tracking-wider text-white/60 shrink-0">{d.short}</span>
                <div className="flex-1 h-6 rounded-md bg-black/30 border border-white/5 overflow-hidden">
                  <div
                    className={`h-full rounded-md ${
                      busiest && d.day === busiest.day
                        ? "bg-gradient-to-r from-[#39FF14]/60 to-[#39FF14]"
                        : "bg-gradient-to-r from-cyan-400/30 to-cyan-400/60"
                    }`}
                    style={{ width: `${(d.games / maxDayGames) * 100}%` }}
                  />
                </div>
                <span className="w-24 text-right text-xs tabular-nums text-white/60 shrink-0">
                  <span className="font-black text-white">{d.games}</span> {d.games === 1 ? "game" : "games"}
                  {d.games > 0 && <span className="block text-white/50">{d.avgPlayers.toFixed(1)} avg</span>}
                </span>
              </div>
            ))}
          </div>
        </section>

        {/* ---- Trend ---- */}
        <section className="bg-white/5 backdrop-blur-xl border border-white/10 rounded-2xl p-4 mb-6">
          <div className="flex items-center gap-2 mb-4">
            <TrendingUp size={14} className="text-[#39FF14]" aria-hidden="true" />
            <h2 className="text-xs font-black tracking-widest uppercase text-white/50">
              Players per game, by month
            </h2>
          </div>
          {trend.length === 0 ? (
            <p className="text-sm text-white/50 py-6 text-center">No games yet.</p>
          ) : (
            <>
              <div className="flex items-end gap-1.5 h-36">
                {trend.map((t) => (
                  <div key={t.key} className="flex-1 min-w-0 h-full flex flex-col justify-end items-center gap-1">
                    <span className="text-[10px] font-black tabular-nums text-white/70">
                      {t.avgPlayers !== null ? t.avgPlayers.toFixed(1) : ""}
                    </span>
                    {t.avgPlayers !== null ? (
                      <div
                        className="w-full max-w-8 rounded-t-md bg-gradient-to-t from-[#39FF14]/30 to-[#39FF14]"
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
                    <p className="text-[10px] text-white/50 truncate">{t.label.split(" ")[0]}</p>
                    <p className="text-[10px] tabular-nums text-cyan-400/80">
                      {t.games > 0 ? `${t.games}×` : "–"}
                    </p>
                  </div>
                ))}
              </div>
              <p className="text-xs text-white/50 mt-3">
                Bars are the average number of players per game; the small number underneath is how many games were played that month.
              </p>
            </>
          )}
        </section>
      </div>
    </main>
  );
}

function Stat({ icon: Icon, label, value, accent }: { icon: typeof Users; label: string; value: string; accent: string }) {
  return (
    <div className="bg-white/5 backdrop-blur-xl border border-white/10 rounded-xl p-3 flex items-center gap-2.5">
      <div className="p-2 rounded-lg bg-black/30 border border-white/5 shrink-0">
        <Icon className={accent} size={16} aria-hidden="true" />
      </div>
      <div className="min-w-0">
        <p className="text-xs font-bold tracking-wider uppercase text-white/40 truncate">{label}</p>
        <p className="text-base md:text-lg font-black text-white truncate">{value}</p>
      </div>
    </div>
  );
}
