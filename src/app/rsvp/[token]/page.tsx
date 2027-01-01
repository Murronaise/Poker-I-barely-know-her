import type { Metadata } from "next";
import Link from "@/lib/groups/nav";
import { ClubDoor } from "@/app/(auth)/_components/ClubDoor";
import HostFacts from "@/components/vault/HostFacts";
import { GO } from "@/components/vault/kit";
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
    <ClubDoor
      plaque={groupName ? `${groupName} invites you to` : "You're invited to"}
      title="Poker Night"
      subtitle={several ? `${nights.length} nights to choose from. Answer each one.` : first.label}
    >
      {several ? (
        <ul className="divide-y divide-white/[0.08] border-y border-white/[0.08]">
          {nights.map((night) => (
            <li key={night.date} className="py-4">
              <NightRsvp token={token} date={night.date} dateLabel={night.label} startTime={night.startTime} initialInCount={night.inCount} />
            </li>
          ))}
        </ul>
      ) : (
        <>
          <HostFacts facts={[["Doors", first.startTime ?? "TBC"], ["Seats taken", first.inCount !== null ? String(first.inCount) : "–"]]} />
          <RsvpButtons token={token} dateLabel={first.label} />
        </>
      )}
      <p className="mt-5 text-center text-[15px] text-[#C9C4B8]">No account needed. This link is just for you.</p>
    </ClubDoor>
  );
}

function ExpiredCard({ calendar = "/games/poll" }: { calendar?: string }) {
  return (
    <ClubDoor shut plaque="Poker Night" title="This link has expired" subtitle="That date's already passed, or the link is too old.">
      <Link href={calendar} className={`${GO} w-full`}>Open the calendar</Link>
    </ClubDoor>
  );
}
