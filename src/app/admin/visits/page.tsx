import { redirect } from "next/navigation";
import { Bell, Clock, Eye, Users } from "lucide-react";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { isAdminDb } from "@/lib/auth";
import { loadAdminAlertsStatus } from "@/lib/admin-alerts-status";
import BackLink from "@/components/BackLink";
import { describeDevice, isRealVisit } from "@/lib/visit-filter";
import RawVisitLog, { type RawVisitRow } from "@/components/admin/RawVisitLog";

// Site Activity — backlog G4. This page's real use is "who hasn't opened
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
  const sb = await createSupabaseServerClient();
  const { data: { user } } = await sb.auth.getUser();
  const userIsAdmin = await isAdminDb(sb, user?.email);
  if (!userIsAdmin) redirect("/");

  const now = getCurrentTimestamp();

  const [{ data: rowsRaw, error: visitsErr }, alertsStatus] = await Promise.all([
    sb
      .from("site_visits")
      .select("*")
      .order("visited_at", { ascending: false })
      .limit(RECENT_FETCH_LIMIT),
    loadAdminAlertsStatus(sb),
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
    <main className="flex-1 md:min-h-0 md:overflow-auto bg-[radial-gradient(circle_at_top,_rgba(57,255,20,0.05)_0%,_rgba(14,17,23,1)_60%)] text-[#FAFAFA] px-4 md:px-6 xl:px-12 py-5">
      <BackLink fallbackHref="/admin" fallbackLabel="Admin" className="mb-6" />

      <div className="max-w-5xl">
        <div className="flex items-center gap-3 mb-6">
          <div className="p-2.5 bg-cyan-400/10 rounded-xl border border-cyan-400/20 shrink-0">
            <Eye className="text-cyan-400" size={22} />
          </div>
          <div>
            <h1 className="text-2xl md:text-4xl font-black tracking-tight uppercase leading-none">
              Site Activity
            </h1>
            <p className="text-white/50 text-base mt-2">Who hasn&apos;t opened the app lately.</p>
            {hiddenCount > 0 && (
              <p className="text-white/30 text-xs mt-1">
                {hiddenCount.toLocaleString()} visits from bots, link previews and test browsers hidden.
              </p>
            )}
          </div>
        </div>

        <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mb-6">
          <Stat icon={Users} label="People tracked" value={people.length.toLocaleString()} accent="text-white/60" />
          <Stat
            icon={Clock}
            label={`Not seen ${STALE_DAYS}+ days`}
            value={staleCount.toLocaleString()}
            accent={staleCount > 0 ? "text-amber-400" : "text-[#39FF14]"}
          />
          <Stat
            icon={Bell}
            label="Alerts on"
            value={alertsStatus ? `${alertsStatus.onCount} of ${alertsStatus.totalCount}` : "—"}
            accent="text-[#39FF14]"
          />
          <Stat icon={Eye} label="Visits (24h)" value={last24h.toLocaleString()} accent="text-cyan-400" />
        </div>

        <div className="bg-white/5 backdrop-blur-xl border border-white/10 rounded-2xl overflow-hidden mb-6">
          <div className="grid grid-cols-12 gap-3 px-4 py-3 border-b border-white/10 bg-black/40 text-xs font-bold text-white/40 uppercase tracking-wider">
            <div className="col-span-5">Person</div>
            <div className="col-span-4 text-right">Last Seen</div>
            <div className="col-span-3 text-right">Alerts</div>
          </div>
          {people.length === 0 ? (
            <p className="text-sm text-white/40 px-4 py-8 text-center">No accounts yet.</p>
          ) : (
            <div className="divide-y divide-white/5">
              {people.map((p) => {
                const stale = !p.lastSeenIso || now - new Date(p.lastSeenIso).getTime() >= STALE_MS;
                return (
                  <div key={p.userId} className="grid grid-cols-12 gap-3 px-4 py-3 items-center">
                    <div className="col-span-5 min-w-0">
                      <p className="text-sm font-bold text-white truncate">{p.name}</p>
                    </div>
                    <div className="col-span-4 text-right">
                      <span className={`text-xs tabular-nums ${stale ? "text-amber-400 font-bold" : "text-white/60"}`}>
                        {p.lastSeenIso ? formatRelative(p.lastSeenIso, now) : "Never"}
                      </span>
                      {stale && (
                        <span className="block text-[10px] font-black uppercase tracking-widest text-amber-400">
                          {STALE_DAYS}+ days
                        </span>
                      )}
                    </div>
                    <div className="col-span-3 text-right">
                      <span
                        className={`text-[10px] font-black uppercase tracking-widest ${
                          p.alertsOn ? "text-[#39FF14]" : "text-white/30"
                        }`}
                      >
                        {p.alertsOn ? "On" : "Off"}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        <RawVisitLog visits={rawVisits} />
      </div>
    </main>
  );
}

// ---------------------------------------------------------------------------

function Stat({ icon: Icon, label, value, accent }: { icon: typeof Eye; label: string; value: string; accent: string }) {
  return (
    <div className="bg-white/5 backdrop-blur-xl border border-white/10 rounded-xl p-3 flex items-center gap-3">
      <div className="p-2 rounded-lg bg-black/30 border border-white/5 shrink-0">
        <Icon className={accent} size={16} />
      </div>
      <div className="min-w-0">
        <p className="text-xs font-bold tracking-widest uppercase text-white/40 truncate">{label}</p>
        <p className="text-base md:text-lg font-black text-white truncate">{value}</p>
      </div>
    </div>
  );
}

function formatRelative(iso: string, now: number): string {
  const ms = now - new Date(iso).getTime();
  if (ms < 60_000) return "just now";
  const min = Math.floor(ms / 60_000);
  if (min < 60) return `${min}m ago`;
  const hrs = Math.floor(min / 60);
  if (hrs < 24) return `${hrs}h ago`;
  const days = Math.floor(hrs / 24);
  if (days < 30) return `${days}d ago`;
  const months = Math.floor(days / 30);
  return `${months}mo ago`;
}
