// POST /api/groups/claim   for when a host has disappeared
//   { ask: true }    a co-host (or anybody, if there isn't one) asks to take over
//   { ask: false }   the host's still here, or whoever asked takes it back
// If the host says nothing for two weeks it changes hands: see handOverGroups.

import { CLAIM_DAYS, dayOf, failed, say, sayNo, tell, type Answer } from "@/lib/groups/joining-db";
import { requireMember } from "@/lib/groups/who";
import { recordAuditServer } from "@/lib/audit-log-server";

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  const who = await requireMember();
  if (who.no) return who.no;
  const body = (await req.json().catch(() => null)) as { ask?: unknown } | null;
  if (typeof body?.ask !== "boolean") return sayNo("gone");
  try {
    const { data, error } = await who.sb.rpc(body.ask ? "ask_for_host" : "stop_claim", { p_user: who.userId });
    if (error) throw error;
    const done = data as Answer;
    if (done.no) return sayNo(done.no);
    await recordAuditServer(who.sb, { id: who.userId }, "settings", who.group.id, body.ask ? "ask_to_take_over" : "stop_take_over", { player_name: who.name });
    if (body.ask) {
      const when = dayOf(new Date(Date.now() + CLAIM_DAYS * 86_400_000));
      if (done.host) await tell(who.group.id, [done.host as string], { title: `Are you still hosting ${who.group.name}?`, body: `${who.name} has asked to take over. If you don't answer by ${when}, they'll be the host.`, path: "/", tag: "host-claim" });
    } else if (done.user) {
      await tell(who.group.id, [done.user as string], { title: `${who.name} is still here`, body: `They're staying on as the host of ${who.group.name}.`, path: "/", tag: "host-claim" });
    }
    return say({ ok: true });
  } catch (err) {
    return failed("asking to take over", err);
  }
}
