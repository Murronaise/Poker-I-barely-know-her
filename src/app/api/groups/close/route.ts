// POST /api/groups/close   { name }   the host closes the group, a week from now
//                          { keep: true }   changes their mind

import { failed, say, sayNo, tell, type Answer } from "@/lib/groups/joining-db";
import { requireHost } from "@/lib/groups/who";
import { recordAuditServer } from "@/lib/audit-log-server";

export const dynamic = "force-dynamic";

const day = (iso: string) => new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "long", timeZone: "Europe/London" });

export async function POST(req: Request) {
  const who = await requireHost("Only the host can close the group.");
  if (who.no) return who.no;
  const body = (await req.json().catch(() => null)) as { name?: unknown; keep?: unknown } | null;
  try {
    const keep = body?.keep === true;
    const { data, error } = keep
      ? await who.sb.rpc("keep_group", { p_user: who.userId })
      : await who.sb.rpc("close_group", { p_user: who.userId, p_name: typeof body?.name === "string" ? body.name : "" });
    if (error) throw error;
    const done = data as Answer;
    if (done.no) return sayNo(done.no);
    await recordAuditServer(who.sb, { id: who.userId }, "settings", who.group.id, keep ? "keep_group" : "close_group", {});
    await tell(who.group.id, "everyone", keep
      ? { title: `${who.group.name} is staying`, body: `${who.name} has changed their mind about closing it.`, path: "/", tag: "closing" }
      : { title: `${who.group.name} closes on ${day(done.closes as string)}`, body: "Save anything you want to keep before then.", path: "/", tag: "closing" }, who.userId);
    return say({ ok: true, closes: done.closes ?? null });
  } catch (err) {
    return failed("closing", err);
  }
}
