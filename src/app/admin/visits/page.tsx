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
    <main className="relative flex-1 md:min-h-0 md:overflow-auto bg-[radial-gradient(circle_at_top,_rgba(34,211,238,0.07)_0%,_rgba(14,17,23,1)_60%)] text-[#FAFAFA] px-4 md:px-6 xl:px-12 py-5">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 h-64 bg-[linear-gradient(rgba(34,211,238,0.05)_1px,transparent_1px),linear-gradient(90deg,rgba(34,211,238,0.05)_1px,transparent_1px)] bg-[size:28px_28px] [mask-image:linear-gradient(to_bottom,black,transparent)]"
      />
      <div className="relative max-w-5xl mx-auto">
        <BackLink fallbackHref="/admin" fallbackLabel="Admin" className="mb-6" />

        <header className="mb-6">
          <span className="inline-flex items-center gap-2 rounded-md border border-cyan-400/30 bg-cyan-400/10 px-2 py-1 font-mono text-[10px] font-bold uppercase tracking-[0.2em] text-cyan-300">
            <span className="size-1.5 rounded-full bg-cyan-400 shadow-[0_0_6px_rgba(34,211,238,0.9)]" aria-hidden="true" />
            Admin · Site activity
          </span>
          <div className="mt-3 flex items-center gap-3">
            <div className="p-2.5 rounded-xl border shrink-0 bg-cyan-400/10 border-cyan-400/25">
              <Eye className="text-cyan-400" size={22} aria-hidden="true" />
            </div>
            <h1 className="text-2xl md:text-4xl font-black tracking-tight uppercase leading-none">Site Activity</h1>
          </div>
          <p className="text-white/60 text-base mt-3">Who hasn&apos;t opened the app lately.</p>
          {hiddenCount > 0 && (
            <p className="mt-1 font-mono text-[11px] tabular-nums text-white/55">
              {hiddenCount.toLocaleString()} visits from bots, link previews and test browsers hidden.
            </p>
          )}
        </header>

        <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mb-6">
          <Stat
            icon={Users}
            label="People tracked"
            value={people.length.toLocaleString()}
            accent="text-white/80"
            tone="border-white/10 bg-white/5"
          />
          <Stat
            icon={Clock}
            label={`Not seen ${STALE_DAYS}+ days`}
            value={staleCount.toLocaleString()}
            accent={staleCount > 0 ? "text-amber-400" : "text-[#39FF14]"}
            tone={staleCount > 0 ? "border-amber-400/25 bg-amber-400/5" : "border-white/10 bg-white/5"}
          />
          <Stat
            icon={Bell}
            label="Alerts on"
            value={alertsStatus ? `${alertsStatus.onCount} of ${alertsStatus.totalCount}` : "—"}
            accent="text-[#39FF14]"
            tone="border-white/10 bg-white/5"
          />
          <Stat
            icon={Eye}
            label="Visits (24h)"
            value={last24h.toLocaleString()}
            accent="text-cyan-400"
            tone="border-cyan-400/20 bg-cyan-400/5"
          />
        </div>

        <div className="bg-white/5 backdrop-blur-xl border border-white/10 rounded-2xl overflow-hidden mb-6">
          <div className="flex items-center justify-between gap-3 border-b border-white/10 bg-black/30 px-4 py-2.5">
            <span className="font-mono text-[11px] font-bold uppercase tracking-[0.2em] text-white/55">Last seen</span>
            {staleCount > 0 ? (
              <span className="inline-flex items-center gap-1.5 rounded-md border border-amber-400/30 bg-amber-400/10 px-2 py-0.5 font-mono text-[11px] font-bold tabular-nums text-amber-300">
                {staleCount} overdue
              </span>
            ) : (
              <span className="font-mono text-[11px] font-bold tabular-nums text-white/50">{people.length} people</span>
            )}
          </div>
          <div className="grid grid-cols-12 gap-3 px-4 py-2 border-b border-white/5 font-mono text-[10px] font-bold text-white/50 uppercase tracking-[0.2em]">
            <div className="col-span-5">Person</div>
            <div className="col-span-4 text-right">Seen</div>
            <div className="col-span-3 text-right">Alerts</div>
          </div>
          {people.length === 0 ? (
            <p className="px-4 py-8 text-center font-mono text-xs font-bold uppercase tracking-[0.2em] text-white/55">
              No accounts yet
            </p>
          ) : (
            <div className="divide-y divide-white/5">
              {people.map((p) => {
                const stale = !p.lastSeenIso || now - new Date(p.lastSeenIso).getTime() >= STALE_MS;
                return (
                  <div
                    key={p.userId}
                    className={`relative grid grid-cols-12 gap-3 px-4 py-3 items-center ${stale ? "bg-amber-400/[0.03]" : ""}`}
                  >
                    {/* Left rail flags anyone not seen in STALE_DAYS+ days. */}
                    <span
                      aria-hidden="true"
                      className={`absolute inset-y-3 left-0 w-0.5 rounded-full ${stale ? "bg-amber-400/80" : "bg-transparent"}`}
                    />
                    <div className="col-span-5 min-w-0">
                      <p className="text-sm font-bold text-white truncate">{p.name}</p>
                    </div>
                    <div className="col-span-4 text-right">
                      <span
                        className={`font-mono text-xs tabular-nums ${stale ? "text-amber-400 font-bold" : "text-white/60"}`}
                      >
                        {p.lastSeenIso ? formatRelative(p.lastSeenIso, now) : "Never"}
                      </span>
                      {stale && (
                        <span className="block font-mono text-[10px] font-bold uppercase tracking-[0.15em] text-amber-400/80">
                          {STALE_DAYS}+ days
                        </span>
                      )}
                    </div>
                    <div className="col-span-3 text-right">
                      <span
                        className={`inline-flex items-center gap-1.5 rounded-md border px-2 py-0.5 font-mono text-[10px] font-bold uppercase tracking-[0.15em] ${
                          p.alertsOn
                            ? "border-[#39FF14]/30 bg-[#39FF14]/10 text-[#39FF14]"
                            : "border-white/15 bg-white/5 text-white/60"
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

function Stat({
  icon: Icon,
  label,
  value,
  accent,
  tone,
}: {
  icon: typeof Eye;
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
