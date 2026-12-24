// POST /api/groups/remove   { member }   (hosts and co-hosts; only the host for a co-host)
// The same as if they'd left: their nights stay, and so does anything they owe.

import { failed, peopleChanged, say, sayNo, type Answer } from "@/lib/groups/joining-db";
import { requireHost } from "@/lib/groups/who";
import { recordAuditServer } from "@/lib/audit-log-server";
import { isUuid } from "@/lib/uuid";

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  const who = await requireHost("Only a host can take somebody out.");
  if (who.no) return who.no;
  const body = (await req.json().catch(() => null)) as { member?: unknown } | null;
  if (!isUuid(body?.member)) return sayNo("gone");
  try {
    const { data, error } = await who.sb.rpc("remove_member", { p_user: who.userId, p_member: body.member });
    if (error) throw error;
    const done = data as Answer;
    if (done.no) return sayNo(done.no);
    peopleChanged();
    await recordAuditServer(who.sb, { id: who.userId }, "player", String(done.name), "take_out", { player_name: done.name });
    return say({ ok: true });
  } catch (err) {
    return failed("taking somebody out", err);
  }
}
