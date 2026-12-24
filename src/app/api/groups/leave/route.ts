// POST /api/groups/leave   Your nights stay, and so does anything you owe. The host has to hand over first.

import { failed, peopleChanged, say, sayNo, tell, type Answer } from "@/lib/groups/joining-db";
import { requireMember } from "@/lib/groups/who";

export const dynamic = "force-dynamic";

export async function POST() {
  const who = await requireMember();
  if (who.no) return who.no;
  try {
    const { data, error } = await who.sb.rpc("leave_group", { p_user: who.userId });
    if (error) throw error;
    const done = data as Answer;
    if (done.no) return sayNo(done.no);
    peopleChanged();
    await tell(who.group.id, "hosts", { title: `${who.name} has left`, body: "Their nights are still in the history.", path: "/admin/people" });
    return say({ ok: true });
  } catch (err) {
    return failed("leaving", err);
  }
}
