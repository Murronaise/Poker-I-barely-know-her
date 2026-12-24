import type { Metadata } from "next";
import Link from "@/lib/groups/nav";
import { CalendarClock, History, Spade } from "lucide-react";
import { verifyRsvpActionToken } from "@/lib/rsvp-action-token";
import type { SupabaseClient } from "@supabase/supabase-js";
import { groupOfAnswerLink } from "@/lib/groups/who";
import { pageIn } from "@/lib/groups/page";
import { GROUP_ONE } from "@/lib/groups/wall";
import { todayIsoLondon, formatStartTime } from "@/lib/push-sends";
import RsvpButtons, { NightRsvp } from "./RsvpButtons";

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

  const { u: userId, o: optionIds } = verified.claims;

  let options: OptionRow[] = [];
  let sb: SupabaseClient | null = null;
  // Said when it isn't Toby's, as they may be in both.
  let groupName: string | null = null;
  let calendar = "/games/poll";
  try {
    const theirs = await groupOfAnswerLink(userId, optionIds);
    sb = theirs?.sb ?? null;
    if (theirs && theirs.groupId !== GROUP_ONE) {
      const { data: group } = await theirs.sb.from("groups").select("name").eq("id", theirs.groupId).maybeSingle();
      groupName = group?.name ?? null;
      calendar = await pageIn(theirs.groupId, calendar);
    }
    const { data, error } = !sb ? { data: null, error: null } : await sb
      .from("poll_options")
      .select("id, game_date, start_time, label")
      .in("id", optionIds);
    if (error) throw error;
    options = (data ?? []) as OptionRow[];
  } catch (err) {
    console.warn(`[rsvp] options lookup failed: ${err instanceof Error ? err.message : String(err)}`);
    return <ExpiredCard />;
  }

  if (!sb) return <ExpiredCard />;

  // Same staleness check /api/rsvp/quick itself applies when the buttons are
  // actually pressed — a cheap recheck so a link that's gone stale since it
  // was sent (e.g. opened days late) doesn't show live buttons that then
  // fail. The token's own 8-day cap already covers most of this.
  const today = todayIsoLondon();
  const futureOptions = options
    .filter((o) => o.game_date >= today)
    .sort((a, b) => a.game_date.localeCompare(b.game_date));
  if (futureOptions.length === 0) {
    return <ExpiredCard calendar={calendar} />;
  }

  // One entry per night the link covers, soonest first.
  const dates = Array.from(new Set(futureOptions.map((o) => o.game_date)));

  // "X already in" for the question state — read-only, best-effort, per night.
  let inByDate: Map<string, number> | null = null;
  try {
    const { data: yesRows, error } = await sb
      .from("rsvps")
      .select("user_id, poll_option_id")
      .in("poll_option_id", futureOptions.map((o) => o.id))
      .eq("response", "yes");
    if (error) throw error;
    const rows = (yesRows ?? []) as { user_id: string; poll_option_id: string }[];
    inByDate = new Map(
      dates.map((date) => {
        const ids = new Set(futureOptions.filter((o) => o.game_date === date).map((o) => o.id));
        return [date, new Set(rows.filter((r) => ids.has(r.poll_option_id)).map((r) => r.user_id)).size];
      }),
    );
  } catch (err) {
    console.warn(`[rsvp] in-count lookup failed: ${err instanceof Error ? err.message : String(err)}`);
  }

  const nights = dates.map((date) => ({
    date,
    label: formatLongDate(date),
    startTime: formatStartTime(futureOptions.find((o) => o.game_date === date)?.start_time),
    inCount: inByDate?.get(date) ?? null,
  }));
  const [first] = nights;
  const several = nights.length > 1;

  return (
    <TicketShell>
      <AdmissionTicket
        tone="live"
        serial={first.date}
        top={
          <>
            <p className="text-xs font-bold uppercase tracking-[0.25em] text-white/60">{groupName ? `${groupName} invites you to` : <>You&apos;re invited to</>}</p>
            <h1 className="mt-1.5 text-3xl font-black uppercase tracking-tight leading-none bg-gradient-to-r from-[#39FF14] via-[#7CFF5B] to-cyan-300 bg-clip-text text-transparent drop-shadow-[0_0_18px_rgba(57,255,20,0.35)]">
              Poker Night
            </h1>

            {several ? (
              <p className="mt-4 text-sm font-bold text-white/60">
                {nights.length} nights to choose from. Answer each one.
              </p>
            ) : (
              <>
                <TicketDate label={first.label} />

                <dl className="mt-5 grid grid-cols-2 divide-x divide-white/10 rounded-2xl border border-white/10 bg-black/25">
                  <div className="px-3 py-3">
                    <dt className="text-xs font-bold uppercase tracking-[0.16em] text-white/55">Doors</dt>
                    <dd className="mt-1 text-lg font-black tabular-nums text-white">{first.startTime ?? "TBC"}</dd>
                  </div>
                  <div className="px-3 py-3">
                    <dt className="text-xs font-bold uppercase tracking-[0.16em] text-white/55">Seats taken</dt>
                    <dd className="mt-1 text-lg font-black tabular-nums text-[#39FF14]">
                      {first.inCount !== null ? first.inCount : "–"}
                    </dd>
                  </div>
                </dl>
              </>
            )}
          </>
        }
        stub={
          several ? (
            <ul className="divide-y divide-dashed divide-white/10">
              {nights.map((night) => (
                <li key={night.date} className="py-4 first:pt-0 last:pb-0">
                  <NightRsvp
                    token={token}
                    date={night.date}
                    dateLabel={night.label}
                    startTime={night.startTime}
                    initialInCount={night.inCount}
                  />
                </li>
              ))}
            </ul>
          ) : (
            <RsvpButtons token={token} dateLabel={first.label} initialInCount={first.inCount} />
          )
        }
      />
      <p className="rise-in mt-5 text-center text-sm text-white/60" style={{ "--rise-delay": "350ms" } as React.CSSProperties}>
        No account needed. This link is just for you.
      </p>
    </TicketShell>
  );
}

// ---------------------------------------------------------------------------
// Admission-ticket presentation. Pure markup — no data access below here.
// ---------------------------------------------------------------------------

/** Notch radius (px) where the ticket is "torn" between body and stub. */
const NOTCH = 14;

/** Cuts two semicircle notches out of the bottom corners (body) or top corners (stub). */
function notchMask(edge: "bottom" | "top"): React.CSSProperties {
  const y = edge === "bottom" ? "100%" : "0%";
  const image = [
    `radial-gradient(circle at 0 ${y}, transparent ${NOTCH}px, #000 ${NOTCH + 0.5}px)`,
    `radial-gradient(circle at 100% ${y}, transparent ${NOTCH}px, #000 ${NOTCH + 0.5}px)`,
  ].join(", ");
  return {
    maskImage: image,
    WebkitMaskImage: image,
    maskSize: "51% 100%",
    WebkitMaskSize: "51% 100%",
    maskPosition: "left, right",
    WebkitMaskPosition: "left, right",
    maskRepeat: "no-repeat",
    WebkitMaskRepeat: "no-repeat",
  };
}

function TicketShell({ children }: { children: React.ReactNode }) {
  return (
    <main className="relative flex-1 min-h-0 flex justify-center overflow-auto px-5 sm:px-6 py-10 bg-[radial-gradient(circle_at_50%_0%,_rgba(57,255,20,0.10)_0%,_rgba(14,17,23,1)_55%)]">
      {/* Soft spotlight behind the ticket */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute left-1/2 top-1/2 h-[26rem] w-[26rem] -translate-x-1/2 -translate-y-1/2 rounded-full bg-[radial-gradient(circle,_rgba(57,255,20,0.06)_0%,_transparent_65%)]"
      />
      <div className="relative my-auto h-fit w-full max-w-sm">{children}</div>
    </main>
  );
}

/** "Saturday 5 December" -> weekday on its own line, day + month large beneath. */
function TicketDate({ label }: { label: string }) {
  const [weekday, ...rest] = label.split(" ");
  return (
    <div className="mt-5">
      <p className="text-xs font-black uppercase tracking-[0.3em] text-[#39FF14]/80">{weekday}</p>
      <p className="mt-1 text-2xl font-black leading-tight text-white">{rest.join(" ")}</p>
    </div>
  );
}

function AdmissionTicket({
  tone,
  serial,
  top,
  stub,
}: {
  tone: "live" | "void";
  serial: string;
  top: React.ReactNode;
  stub: React.ReactNode;
}) {
  const live = tone === "live";
  // Decorative serial from the game date, e.g. "2026-12-05" -> "No. 261205".
  const serialNo = serial.replaceAll("-", "").slice(2);

  return (
    <div className="animate-fade-up relative">
      {/* Ambient glow under the whole ticket */}
      <div
        aria-hidden="true"
        className={`pointer-events-none absolute -inset-3 rounded-[2rem] blur-2xl ${live ? "bg-[#39FF14]/[0.07]" : "bg-white/[0.03]"}`}
      />

      {/* Ticket body */}
      <section
        style={notchMask("bottom")}
        className={`relative overflow-hidden rounded-t-3xl border border-b-0 backdrop-blur-xl px-6 pt-4 pb-7 text-center ${
          live ? "border-[#39FF14]/25 bg-white/[0.06]" : "border-white/10 bg-white/[0.04]"
        }`}
      >
        <div
          aria-hidden="true"
          className={`absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent to-transparent ${live ? "via-[#39FF14]/80" : "via-white/25"}`}
        />
        {/* Faint guilloché-style diagonal pattern */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 opacity-[0.05] bg-[repeating-linear-gradient(135deg,_#fff_0_1px,_transparent_1px_9px)]"
        />

        <div className="relative flex items-center justify-between border-b border-dashed border-white/10 pb-3 mb-5 font-mono text-xs font-bold uppercase tracking-[0.2em]">
          <span className={live ? "text-[#39FF14]" : "text-white/55"}>Admit one</span>
          <span className="flex items-center gap-1.5 text-white/50">
            <Spade size={11} aria-hidden="true" className={live ? "text-[#39FF14]/70" : "text-white/50"} fill="currentColor" />
            No. {serialNo}
          </span>
        </div>

        <div className="relative">{top}</div>
      </section>

      {/* Perforation: semicircle outlines + dashed tear line */}
      <div aria-hidden="true" className="relative h-0">
        <span
          className={`absolute top-0 left-0 -translate-x-1/2 -translate-y-1/2 rounded-full border [clip-path:inset(0_0_0_50%)] ${live ? "border-[#39FF14]/25" : "border-white/10"}`}
          style={{ width: NOTCH * 2, height: NOTCH * 2 }}
        />
        <span
          className={`absolute top-0 right-0 translate-x-1/2 -translate-y-1/2 rounded-full border [clip-path:inset(0_50%_0_0)] ${live ? "border-[#39FF14]/25" : "border-white/10"}`}
          style={{ width: NOTCH * 2, height: NOTCH * 2 }}
        />
        <span
          className="absolute top-0 -translate-y-1/2 border-t-2 border-dashed border-white/15"
          style={{ left: NOTCH + 6, right: NOTCH + 6 }}
        />
      </div>

      {/* Tear-off stub */}
      <section
        style={notchMask("top")}
        className={`relative rounded-b-3xl border border-t-0 backdrop-blur-xl px-6 pt-6 pb-6 text-center ${
          live ? "border-[#39FF14]/25 bg-white/[0.035]" : "border-white/10 bg-white/[0.025]"
        }`}
      >
        {stub}
      </section>
    </div>
  );
}

function ExpiredCard({ calendar = "/games/poll" }: { calendar?: string }) {
  return (
    <TicketShell>
      <AdmissionTicket
        tone="void"
        serial="0000-00-00"
        top={
          <div className="relative py-2">
            <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl border border-white/10 bg-white/5">
              <History size={26} className="text-white/55" aria-hidden="true" />
            </div>
            <p className="text-lg font-black text-white/75">This link has expired</p>
            <p className="mt-1 text-sm text-white/60">
              That date&apos;s already passed, or the link is too old.
            </p>
            {/* "Void" stamp across the ticket */}
            <span
              aria-hidden="true"
              className="pointer-events-none absolute right-0 -top-1 rotate-12 rounded-md border-2 border-red-400/50 px-2 py-0.5 font-mono text-xs font-black uppercase tracking-[0.2em] text-red-400/60"
            >
              Void
            </span>
          </div>
        }
        stub={
          <Link
            href={calendar}
            className="inline-flex w-full min-h-12 items-center justify-center gap-2 rounded-2xl bg-[#39FF14] px-5 py-3 text-sm font-black uppercase tracking-widest text-black transition-shadow hover:shadow-[0_0_30px_rgba(57,255,20,0.35)]"
          >
            <CalendarClock size={18} aria-hidden="true" />
            Open the calendar
          </Link>
        }
      />
    </TicketShell>
  );
}
