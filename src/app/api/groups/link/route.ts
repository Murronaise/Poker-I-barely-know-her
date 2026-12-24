// POST /api/groups/link   (hosts and co-hosts)   A new joining code. The old link stops working at once.

import { failed, say, newJoinCode } from "@/lib/groups/joining-db";
import { requireHost } from "@/lib/groups/who";
import { recordAuditServer } from "@/lib/audit-log-server";

export const dynamic = "force-dynamic";

export async function POST() {
  const who = await requireHost("Only a host can make a new link.");
  if (who.no) return who.no;
  try {
    const join = newJoinCode();
    const { error } = await who.sb.from("groups").update({ join_code: join }).eq("id", who.group.id);
    if (error) throw error;
    await recordAuditServer(who.sb, { id: who.userId }, "settings", who.group.id, "new_link", {});
    return say({ ok: true, join });
  } catch (err) {
    return failed("a new link", err);
  }
}
