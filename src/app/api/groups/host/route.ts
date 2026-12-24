// POST /api/groups/host
//   { member, money }   the host asks somebody to take over (member null takes it back)
//   { yes }             whoever was asked answers. Nothing changes hands until they say yes.

import { failed, peopleChanged, say, sayNo, tell, type Answer } from "@/lib/groups/joining-db";
import { requireMember } from "@/lib/groups/who";
import { recordAuditServer } from "@/lib/audit-log-server";
import { isUuid } from "@/lib/uuid";

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  const who = await requireMember();
  if (who.no) return who.no;
  const body = (await req.json().catch(() => null)) as { member?: unknown; money?: unknown; yes?: unknown } | null;
  try {
    if (typeof body?.yes === "boolean") {
      const { data, error } = await who.sb.rpc("answer_host", { p_user: who.userId, p_yes: body.yes });
      if (error) throw error;
      const done = data as Answer;
      if (done.no) return sayNo(done.no);
      if (body.yes) {
        peopleChanged();
        await recordAuditServer(who.sb, { id: who.userId }, "settings", who.group.id, "new_host", { player_name: who.name });
      }
      if (done.user) {
        await tell(who.group.id, [done.user as string], body.yes
          ? { title: `${who.name} is the host now`, body: "You're a co-host until you leave.", path: "/admin/people" }
          : { title: `${who.name} said no`, body: "You're still the host. You can ask somebody else.", path: "/admin/people" });
      }
      return say({ ok: true });
    }
    if (body?.member !== null && !isUuid(body?.member)) return sayNo("gone");
    const { data, error } = await who.sb.rpc("offer_host", { p_user: who.userId, p_member: body.member, p_money: body.money === true });
    if (error) throw error;
    const done = data as Answer;
    if (done.no) return sayNo(done.no);
    if (done.user) await tell(who.group.id, [done.user as string], { title: `Will you host ${who.group.name}?`, body: `${who.name} has asked you to take over. Say yes or no.`, path: "/admin/people", tag: "new-host" });
    return say({ ok: true });
  } catch (err) {
    return failed("handing over", err);
  }
}
