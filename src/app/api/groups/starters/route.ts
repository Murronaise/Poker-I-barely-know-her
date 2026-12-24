// GET  /api/groups/starters?code=   Does it still work? So nobody fills it all in for nothing.
// POST /api/groups/starters   { note }   (the app's owner)   A code that lets one person start one group.

import { tidyCode } from "@/lib/groups/joining";
import { failed, makeStartCode, requireLogin, say, startCodeWorks } from "@/lib/groups/joining-db";
import { ownsTheApp } from "@/lib/groups/who";

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  const who = await requireLogin(req);
  if (who.no) return who.no;
  try {
    if (!(await ownsTheApp(who.userId))) return say({ ok: false, error: "Only the app's owner can do that." }, 403);
    const note = (await req.json().catch(() => null))?.note;
    return say({ ok: true, made: await makeStartCode(typeof note === "string" && note.trim() ? note.trim().slice(0, 60) : null) });
  } catch (err) {
    return failed("a start code", err);
  }
}

export async function GET(req: Request) {
  const code = tidyCode(new URL(req.url).searchParams.get("code"));
  try {
    return say({ ok: true, works: !!code && (await startCodeWorks(code)) });
  } catch (err) {
    return failed("checking a start code", err);
  }
}
