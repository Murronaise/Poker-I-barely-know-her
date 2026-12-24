// POST /api/groups/answer   { request, yes }   (hosts and co-hosts)
// "Is this Dana?" Yes gives them Dana's place, nights and all.

import { failed, peopleChanged, say, sayNo, tell, type Answer } from "@/lib/groups/joining-db";
import { requireHost } from "@/lib/groups/who";
import { recordAuditServer } from "@/lib/audit-log-server";
import { isUuid } from "@/lib/uuid";

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  const who = await requireHost("Only a host can let people in.");
  if (who.no) return who.no;
  const body = (await req.json().catch(() => null)) as { request?: unknown; yes?: unknown } | null;
  if (!isUuid(body?.request) || typeof body.yes !== "boolean") return sayNo("gone");
  try {
    const { data, error } = await who.sb.rpc("answer_join", { p_user: who.userId, p_request: body.request, p_yes: body.yes });
    if (error) throw error;
    const done = data as Answer;
    if (done.no) return sayNo(done.no);
    if (body.yes) {
      peopleChanged();
      await recordAuditServer(who.sb, { id: who.userId }, "player", done.user as string, "let_in", { player_name: done.name });
      await tell(who.group.id, [done.user as string], { title: "You're in", body: `${who.name} says hello. Welcome to ${who.group.name}.`, path: "/" });
    }
    return say({ ok: true });
  } catch (err) {
    return failed("answering", err);
  }
}
