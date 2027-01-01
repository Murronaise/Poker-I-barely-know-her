import { drawForGroup } from "@/lib/groups/settings-db";
import Link from "@/lib/groups/nav";
import HostFacts from "@/components/vault/HostFacts";
import { choice } from "@/components/vault/kit";
import { ROW, RowEnd, RowWords } from "@/components/vault/Row";
import { getSharedData } from "@/lib/shared-data";
import { aliasMapFromPairs, canonicalisePlayerName } from "@/lib/player-aliases";
import { formatGameDate, todayUk } from "@/lib/format";
import {
  attendanceSummary,
  monthlyTrend,
  playerAbsences,
  bestTurnoutDay,
  weekdayTurnout,
  type NightPlayed,
} from "@/lib/attendance-analytics";
import PageFrame from "@/components/groups/PageFrame";
import PlayerAvatar from "@/components/PlayerAvatar";
import { hostPage } from "@/lib/groups/page";

// Admin attendance analytics (roadmap M4): who has drifted away, which night
// of the week works best, and whether turnout is rising or falling. All of it
// is worked out from the games the app already stores (names merged), so
// there's no new table. Admin-only, checked on the server like every Admin page.

const WEEK_CHOICES = [4, 6, 8, 12] as const;
const DEFAULT_WEEKS = 6;
const HEAD = "text-[19px] font-bold leading-tight";

function ukTodayKey(): string {
  const d = todayUk();
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export default async function View({ groupId, searchParams }: {
  groupId: string;
  searchParams: Promise<{ weeks?: string }>;
}) {
  await drawForGroup(groupId);
  await hostPage(groupId, "/admin/attendance");

  const { weeks: weeksParam } = await searchParams;
  const parsed = Number(weeksParam);
  const weeks = (WEEK_CHOICES as readonly number[]).includes(parsed) ? parsed : DEFAULT_WEEKS;

  const shared = await getSharedData(groupId);
  const aliases = aliasMapFromPairs(shared.aliasPairs);
  // Turning up for a points night counts as turning up.
  const games: NightPlayed[] = [
    ...shared.statGames,
    ...shared.pointsNights.map((n) => ({ date: n.playedAt, playedAt: n.playedAt, players: n.players.filter((p) => !p.guest) })),
  ];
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
  const mostPlayers = Math.max(1, ...days.map((d) => d.avgPlayers));
  const best = bestTurnoutDay(days);
  const trend = monthlyTrend(games, todayKey, 12);
  const maxAvg = Math.max(1, ...trend.map((t) => t.avgPlayers ?? 0));

  return (
    <PageFrame
      back={["/admin", "Host tools"]}
      icon="dates"
      title="Attendance"
      lead="Who's drifted away, which night works best, and how turnout is moving."
      direct
    >
      <HostFacts
        facts={[
          ["Nights", summary.games.toLocaleString()],
          ["Players a night", summary.avgPlayers ? summary.avgPlayers.toFixed(1) : "None yet"],
          ["Best turnout", best ? best.label : "None yet"],
          [`Away ${weeks} weeks or more`, away.length.toLocaleString(), away.length > 0],
        ]}
      />

      <section className="pt-7">
        <h2 className={HEAD}>Hasn&apos;t played in {weeks} weeks or more</h2>
        <div className="mt-3 grid grid-cols-4 gap-2" role="group" aria-label="Weeks without a game">
          {WEEK_CHOICES.map((w) => (
            <Link key={w} href={`/admin/attendance?weeks=${w}`} replace scroll={false} aria-current={w === weeks ? "true" : undefined} className={`${choice(w === weeks)} inline-flex items-center justify-center whitespace-pre tabular-nums`}>
              {w}<span className="max-[374px]:sr-only"> weeks</span>
            </Link>
          ))}
        </div>
        {away.length === 0 ? (
          <p className="pt-5 text-[17px] leading-snug text-[#C9C4B8]">
            Nobody&apos;s been away that long. {activeCount} {activeCount === 1 ? "player has" : "players have"} played recently.
          </p>
        ) : (
          <ul className="pt-2">
            {away.map((a) => (
              <li key={a.name} className={ROW}>
                <PlayerAvatar name={a.name} avatarUrl={shared.avatarMap[a.name]} size={44} className="shrink-0 rounded-full border border-white/20" />
                <RowWords title={a.name} detail={`Last played ${formatGameDate(a.lastPlayedKey)}, ${a.gamesPlayed} ${a.gamesPlayed === 1 ? "night" : "nights"} in all`} />
                <RowEnd tone="wait">{a.weeksAgo} weeks</RowEnd>
              </li>
            ))}
          </ul>
        )}
        {neverPlayed.length > 0 && (
          <p className="pt-4 text-[15px] leading-snug text-[#C9C4B8]">
            <b className="text-white">Never played:</b> {neverPlayed.map((p) => p.name).join(", ")}
          </p>
        )}
      </section>

      <section className="pt-8">
        <h2 className={HEAD}>Turnout by day of the week</h2>
        {best && <p className="mt-0.5 text-[15px] text-[#C9C4B8]">{best.label} brings the most people out</p>}
        <div className="space-y-2.5 pt-3">
          {days.map((d) => {
            const isPeak = best !== null && d.day === best.day;
            return (
              <div key={d.day} className="flex items-center gap-3">
                <span className={`w-10 shrink-0 text-[15px] font-semibold ${isPeak ? "text-white" : "text-[#C9C4B8]"}`}>{d.short}</span>
                <div className="h-6 flex-1 overflow-hidden rounded-[3px] bg-black shadow-[inset_0_0_0_1px_#ffffff14]">
                  <div className={`h-full rounded-[3px] ${isPeak ? "bg-[linear-gradient(#F5DBA6,#C79A55)]" : "bg-[linear-gradient(#93692F,#5f4520)]"}`} style={{ width: `${(d.avgPlayers / mostPlayers) * 100}%` }} />
                </div>
                <span className="w-24 shrink-0 text-right text-[14px] leading-tight tabular-nums text-[#C9C4B8]">
                  {d.games > 0 ? (
                    <>
                      <b className="text-[15px] text-white">{d.avgPlayers.toFixed(1)}</b> players
                      <span className="block">{d.games} {d.games === 1 ? "night" : "nights"}</span>
                    </>
                  ) : (
                    "Not played"
                  )}
                </span>
              </div>
            );
          })}
        </div>
      </section>

      <section className="pt-8">
        <h2 className={HEAD}>Players a night, by month</h2>
        {trend.length === 0 ? (
          <p className="pt-3 text-[17px] text-[#C9C4B8]">No nights yet</p>
        ) : (
          <>
            <div className="mt-3 flex h-36 items-end gap-1 border-b border-[#93692F]">
              {trend.map((t) => (
                <div key={t.key} className="flex h-full min-w-0 flex-1 flex-col items-center justify-end gap-1">
                  <span className="text-[13px] font-bold tabular-nums">{t.avgPlayers !== null ? t.avgPlayers.toFixed(1) : ""}</span>
                  {t.avgPlayers !== null ? (
                    <div className="w-full max-w-8 rounded-t-[3px] bg-[linear-gradient(#E8C98F,#93692F)]" style={{ height: `${Math.max(6, (t.avgPlayers / maxAvg) * 100)}px` }} />
                  ) : (
                    <div className="h-0.5 w-full max-w-8 bg-white/15" />
                  )}
                </div>
              ))}
            </div>
            <div className="mt-1.5 flex gap-1 text-[13px] max-[359px]:text-[12px] tabular-nums text-[#C9C4B8]">
              {trend.map((t) => (
                <div key={t.key} className="min-w-0 flex-1 text-center">
                  <p className="-mx-1 tracking-tighter">{t.label.split(" ")[0]}</p>
                  <p>{t.games}</p>
                </div>
              ))}
            </div>
            <p className="mt-3 text-[15px] leading-snug text-[#C9C4B8]">Each bar is the average number of players a night. The number underneath is how many nights you played that month.</p>
          </>
        )}
      </section>
    </PageFrame>
  );
}
