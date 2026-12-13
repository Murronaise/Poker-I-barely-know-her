import type { Metadata } from "next";
import Link from "next/link";
import { CalendarClock, History } from "lucide-react";
import { verifyRsvpActionToken } from "@/lib/rsvp-action-token";
import { createSupabaseServiceClient } from "@/lib/supabase/service";
import { todayIsoLondon, formatStartTime } from "@/lib/push-sends";
import RsvpButtons from "./RsvpButtons";

// Standalone, no-login landing page for the one-tap RSVP link carried by a
// push notification (iPhone ignores the native notification action buttons,
// so it just opens this page's URL) or pasted straight into WhatsApp — see
// backlog item F4. The token (src/lib/rsvp-action-token.ts) already names
// the user and the calendar options it may answer; /api/rsvp/quick (reused
// as-is below, from the client component) does the actual verify + write.
//
// This is a Server Component specifically so it can call the server-only
// verifyRsvpActionToken()/service client directly — never import either
// into a client component.

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "RSVP",
  robots: { index: false, follow: false },
};

type OptionRow = { id: string; game_date: string; start_time: string; label: string };

/** "2026-12-05" -> "Saturday 5 December" (plus the year if it isn't this year). TZ-independent. */
function formatLongDate(iso: string, now: Date = new Date()): string {
  const [y, m, d] = iso.split("-").map((n) => parseInt(n, 10));
  const date = new Date(Date.UTC(y, m - 1, d));
  return date.toLocaleDateString("en-GB", {
    weekday: "long",
    day: "numeric",
    month: "long",
    timeZone: "UTC",
    ...(y === now.getFullYear() ? {} : { year: "numeric" }),
  });
}

export default async function RsvpTokenPage({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  const { token } = await params;

  const verified = verifyRsvpActionToken(token);
  if (!verified.ok) {
    // Honest but unspecific in the UI (don't distinguish expired / bad
    // signature / malformed) — the reason is only useful server-side.
    console.warn(`[rsvp] invalid token: ${verified.error}`);
    return <ExpiredCard />;
  }

  const { o: optionIds } = verified.claims;

  let options: OptionRow[] = [];
  try {
    const sb = createSupabaseServiceClient();
    const { data, error } = await sb
      .from("poll_options")
      .select("id, game_date, start_time, label")
      .in("id", optionIds);
    if (error) throw error;
    options = (data ?? []) as OptionRow[];
  } catch (err) {
    console.warn(`[rsvp] options lookup failed: ${err instanceof Error ? err.message : String(err)}`);
    return <ExpiredCard />;
  }

  // Same staleness check /api/rsvp/quick itself applies when the buttons are
  // actually pressed — a cheap recheck so a link that's gone stale since it
  // was sent (e.g. opened days late) doesn't show live buttons that then
  // fail. The token's own 8-day cap already covers most of this.
  const today = todayIsoLondon();
  const futureOptions = options
    .filter((o) => o.game_date >= today)
    .sort((a, b) => a.game_date.localeCompare(b.game_date));
  if (futureOptions.length === 0) {
    return <ExpiredCard />;
  }

  const primaryDate = futureOptions[0].game_date;
  const sameDateOptions = futureOptions.filter((o) => o.game_date === primaryDate);
  const startTime = formatStartTime(sameDateOptions[0]?.start_time);

  // "X already in" for the question state — read-only, best-effort.
  let inCount: number | null = null;
  try {
    const sb = createSupabaseServiceClient();
    const { data: yesRows, error } = await sb
      .from("rsvps")
      .select("user_id")
      .in("poll_option_id", futureOptions.map((o) => o.id))
      .eq("response", "yes");
    if (error) throw error;
    inCount = new Set(((yesRows ?? []) as { user_id: string }[]).map((r) => r.user_id)).size;
  } catch (err) {
    console.warn(`[rsvp] in-count lookup failed: ${err instanceof Error ? err.message : String(err)}`);
  }

  return (
    <main className="flex-1 min-h-0 flex items-center justify-center px-4 sm:px-6 py-10 bg-[radial-gradient(circle_at_top,_rgba(57,255,20,0.08)_0%,_rgba(14,17,23,1)_60%)] overflow-auto">
      <div className="animate-fade-up relative max-w-sm w-full text-center overflow-hidden bg-white/5 backdrop-blur-xl border border-white/10 rounded-3xl p-6 sm:p-8 shadow-[0_0_50px_rgba(0,0,0,0.5)]">
        <div aria-hidden="true" className="absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-[#39FF14]/70 to-transparent" />

        <div className="mx-auto mb-4 h-14 w-14 rounded-2xl bg-[#39FF14]/15 flex items-center justify-center">
          <CalendarClock size={26} className="text-[#39FF14]" aria-hidden="true" />
        </div>

        <p className="text-xs font-black uppercase tracking-widest text-[#39FF14] mb-1">Poker Night</p>
        <h1 className="text-xl md:text-2xl font-black mb-1">{formatLongDate(primaryDate)}</h1>
        <p className="text-sm text-white/50 mb-6">
          {startTime ? `Starts ${startTime}` : "Time TBC"}
          {inCount !== null ? ` · ${inCount} already in` : ""}
        </p>

        <RsvpButtons
          token={token}
          dateLabel={formatLongDate(primaryDate)}
          initialInCount={inCount}
        />

        <p className="text-[11px] text-white/30 mt-5">No account needed — this link is just for you.</p>
      </div>
    </main>
  );
}

function ExpiredCard() {
  return (
    <main className="flex-1 min-h-0 flex items-center justify-center px-4 sm:px-6 py-10 bg-[radial-gradient(circle_at_top,_rgba(57,255,20,0.08)_0%,_rgba(14,17,23,1)_60%)] overflow-auto">
      <div className="animate-fade-up relative max-w-sm w-full text-center overflow-hidden bg-white/5 backdrop-blur-xl border border-white/10 rounded-3xl p-6 sm:p-8 shadow-[0_0_50px_rgba(0,0,0,0.5)]">
        <div aria-hidden="true" className="absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-white/20 to-transparent" />

        <div className="mx-auto mb-4 h-14 w-14 rounded-2xl bg-white/5 flex items-center justify-center">
          <History size={26} className="text-white/40" aria-hidden="true" />
        </div>

        <p className="text-lg font-black text-white/70 mb-1">This link has expired</p>
        <p className="text-sm text-white/40 mb-5">
          That date&apos;s already passed, or the link is too old.
        </p>
        <Link
          href="/games/poll"
          className="inline-flex min-h-11 items-center justify-center px-5 py-3 rounded-xl bg-[#39FF14] text-black font-black uppercase tracking-widest text-sm hover:shadow-[0_0_30px_rgba(57,255,20,0.3)] transition-all"
        >
          Open the calendar
        </Link>
      </div>
    </main>
  );
}
