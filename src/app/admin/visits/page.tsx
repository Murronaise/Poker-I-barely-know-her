import { loadAdminAlertsStatus } from "@/lib/admin-alerts-status";
import PageFrame from "@/components/groups/PageFrame";
import HostFacts from "@/components/vault/HostFacts";
import { ROW, RowEnd, RowWords } from "@/components/vault/Row";
import PlayerAvatar from "@/components/PlayerAvatar";
import { GROUP_ONE } from "@/lib/groups/service";
import { getSharedData } from "@/lib/shared-data";
import { describeDevice, isRealVisit } from "@/lib/visit-filter";
import RawVisitLog, { type RawVisitRow } from "@/components/admin/RawVisitLog";
import { ownerPage } from "@/lib/groups/page";

// Who&apos;s about — backlog G4. This page's real use is "who hasn't opened
// the app lately?", so it shows exactly that per known person: last seen,
// a clear flag once that's 30+ days ago, and whether they have game alerts
// on (reusing the same "reachable by push" logic as the admin home's Alerts
// card — see src/lib/admin-alerts-status.ts, the shared helper both now
// call). The raw per-visit log (path, device, referer) that used to be the
// whole page is kept, but collapsed below the fold — occasional debugging
// only, not the headline.

type SiteVisitRow = {
  id: string;
  visitor_key: string;
  user_id: string | null;
  email: string | null;
  player_name: string | null;
  path: string;
  user_agent: string | null;
  referer: string | null;
  visited_at: string;
  device_id: string | null;
};

const RECENT_FETCH_LIMIT = 5000;
const RAW_LOG_LIMIT = 100;
const STALE_DAYS = 30;
const STALE_MS = STALE_DAYS * 24 * 60 * 60 * 1000;

export const dynamic = "force-dynamic";

type PersonRow = {
  userId: string;
  name: string;
  alertsOn: boolean;
  lastSeenIso: string | null;
};

function getCurrentTimestamp(): number {
  return Date.now();
}

export default async function AdminVisitsPage() {
  const { sb } = await ownerPage("/admin/visits");

  const now = getCurrentTimestamp();

  const [{ data: rowsRaw, error: visitsErr }, alertsStatus, shared] = await Promise.all([
    sb
      .from("site_visits")
      .select("*")
      .order("visited_at", { ascending: false })
      .limit(RECENT_FETCH_LIMIT),
    loadAdminAlertsStatus(GROUP_ONE),
    getSharedData(GROUP_ONE),
  ]);
  if (visitsErr) {
    console.error("[admin/visits] fetch failed", visitsErr);
  }

  // Hide bots, link previews and test browsers, including rows recorded
  // before the tracker started skipping them.
  const allRows: SiteVisitRow[] = (rowsRaw ?? []) as SiteVisitRow[];
  const rows = allRows.filter(isRealVisit);
  const hiddenCount = allRows.length - rows.length;

  // rows are sorted desc by visited_at, so the first row seen for a
  // user_id is that person's most recent visit.
  const lastSeenByUserId = new Map<string, string>();
  for (const r of rows) {
    if (r.user_id && !lastSeenByUserId.has(r.user_id)) {
      lastSeenByUserId.set(r.user_id, r.visited_at);
    }
  }

  const people: PersonRow[] = (alertsStatus?.users ?? []).map((u) => ({
    userId: u.userId,
    name: u.name,
    alertsOn: u.on,
    lastSeenIso: lastSeenByUserId.get(u.userId) ?? null,
  }));
  // Most overdue first — never seen, then longest ago — since the point of
  // this page is spotting who hasn't opened the app lately.
  people.sort((a, b) => {
    const am = a.lastSeenIso ? new Date(a.lastSeenIso).getTime() : -Infinity;
    const bm = b.lastSeenIso ? new Date(b.lastSeenIso).getTime() : -Infinity;
    return am - bm;
  });

  const staleCount = people.filter(
    (p) => !p.lastSeenIso || now - new Date(p.lastSeenIso).getTime() >= STALE_MS,
  ).length;
  const last24h = rows.filter((r) => now - new Date(r.visited_at).getTime() < 24 * 3600 * 1000).length;

  const rawVisits: RawVisitRow[] = rows.slice(0, RAW_LOG_LIMIT).map((r) => ({
    id: r.id,
    label: r.player_name ?? r.email ?? describeDevice(r.user_agent),
    path: r.path,
    visitedAtIso: r.visited_at,
  }));

  return (
    <PageFrame back={["/admin", "Host tools"]} icon="eye" title="Who's about" lead="Who hasn't opened the app lately.">
      <HostFacts
        facts={[
          ["People", people.length.toLocaleString()],
          [`Not seen for ${STALE_DAYS} days`, staleCount.toLocaleString(), staleCount > 0],
          ["Alerts on", alertsStatus ? `${alertsStatus.onCount} of ${alertsStatus.totalCount}` : "Couldn't load"],
          ["Visits in the last day", last24h.toLocaleString()],
        ]}
      />
      <h2 className="pt-7 text-[19px] font-bold leading-tight">Last seen</h2>
      {people.length === 0 && <p className="pt-3 text-[17px] text-[#C9C4B8]">No accounts yet</p>}
      <ul>
        {people.map((p) => {
          const stale = !p.lastSeenIso || now - new Date(p.lastSeenIso).getTime() >= STALE_MS;
          return (
            <li key={p.userId} className={ROW}>
              <PlayerAvatar name={p.name} avatarUrl={shared.avatarMap[p.name]} size={44} className="shrink-0 rounded-full border border-white/20" />
              <RowWords title={p.name} detail={p.alertsOn ? "Alerts on" : "Alerts off"} />
              <RowEnd tone={stale ? "wait" : "plain"}>{p.lastSeenIso ? formatRelative(p.lastSeenIso, now) : "Never"}</RowEnd>
            </li>
          );
        })}
      </ul>
      <RawVisitLog visits={rawVisits} />
      {hiddenCount > 0 && <p className="pt-4 text-[15px] leading-snug text-[#C9C4B8]">{hiddenCount.toLocaleString()} visits from bots, link previews and test browsers hidden.</p>}
    </PageFrame>
  );
}

function formatRelative(iso: string, now: number): string {
  const ms = now - new Date(iso).getTime();
  if (ms < 60_000) return "just now";
  const min = Math.floor(ms / 60_000);
  if (min < 60) return min === 1 ? "1 min ago" : `${min} mins ago`;
  const hrs = Math.floor(min / 60);
  if (hrs < 24) return hrs === 1 ? "1 hour ago" : `${hrs} hours ago`;
  const days = Math.floor(hrs / 24);
  if (days < 30) return days === 1 ? "1 day ago" : `${days} days ago`;
  const months = Math.floor(days / 30);
  return months === 1 ? "1 month ago" : `${months} months ago`;
}
