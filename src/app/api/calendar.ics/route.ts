// A group's calendar, to add to a phone's own. Toby's group is open to look at,
// so it's the same address for everybody, as it always has been. In any other
// group (/g/<code>/api/calendar.ics) it sends each member on to an address of
// their own, as a calendar app can't log in (src/lib/groups/calendar-link.ts).

import { NextResponse, type NextRequest } from "next/server";
import { groupCalendar } from "@/lib/groups/calendar-feed";
import { calendarPath } from "@/lib/groups/calendar-link";
import { pageIn } from "@/lib/groups/page";
import { requireMember, wantedGroup } from "@/lib/groups/who";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { GROUP_HEADER } from "@/lib/groups/address";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const wait = () => new NextResponse("Calendar temporarily unavailable", { status: 503, headers: { "Cache-Control": "no-store" } });
  try {
    // Nobody has to be let in to Toby's.
    if (!req.headers.has(GROUP_HEADER)) {
      const group = await wantedGroup();
      return group ? await groupCalendar(await createSupabaseServerClient(group.id), group, false) : wait();
    }
    const who = await requireMember();
    if (who.no) {
      if (who.no.status !== 401) return who.no;
      const group = await wantedGroup();
      const next = group ? await pageIn(group.id, "/") : "/";
      return NextResponse.redirect(new URL(`/login?message=login-required&next=${encodeURIComponent(next)}`, req.url));
    }
    const res = NextResponse.redirect(new URL(await calendarPath(who), req.url));
    res.headers.set("Cache-Control", "private, no-store");
    return res;
  } catch (err) {
    console.error("[calendar.ics] failed", err);
    return wait();
  }
}
