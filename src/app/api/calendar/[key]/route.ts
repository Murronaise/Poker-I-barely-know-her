// One member's own address for their group's calendar. Nobody's logged in: the
// address is the key, and it stops when they leave (src/lib/groups/calendar-link.ts).

import { NextResponse } from "next/server";
import { groupCalendar } from "@/lib/groups/calendar-feed";
import { calendarFor } from "@/lib/groups/calendar-link";
import { createGroupClient } from "@/lib/groups/service";

export const dynamic = "force-dynamic";

const say = (words: string, status: number) => new NextResponse(words, { status, headers: { "Cache-Control": "no-store" } });

export async function GET(_: Request, { params }: { params: Promise<{ key: string }> }) {
  try {
    const group = await calendarFor((await params).key);
    if (!group) return say("This calendar's address doesn't work any more", 404);
    return await groupCalendar(createGroupClient(group.groupId), { id: group.groupId, name: group.name }, true);
  } catch (err) {
    console.error("[calendar] failed", err);
    // Not "gone", or the phone would take the nights out.
    return say("Calendar temporarily unavailable", 503);
  }
}
