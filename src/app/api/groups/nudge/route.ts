// POST /api/groups/nudge   { code }   Still waiting to be let in: reminds the hosts, once an hour at most.

import { tidyCode } from "@/lib/groups/joining";
import { atTheDoor, failed, nudgeHosts, requireLogin, say, sayNo, tell, waitingOn } from "@/lib/groups/joining-db";

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  const who = await requireLogin(req);
  if (who.no) return who.no;
  const code = tidyCode((await req.json().catch(() => null))?.code);
  if (!code) return sayNo("code");
  try {
    const door = await atTheDoor(code);
    const mine = door && (await waitingOn(who.userId, door.id));
    if (!door || !mine || mine.refused) return sayNo("gone");
    if (!(await nudgeHosts(who.userId, door.id))) return say({ ok: false, error: `You've nudged ${door.host} already. Try again in an hour.` }, 429);
    await tell(door.id, "hosts", { title: `${mine.name} is still waiting`, body: "Say yes or no, and they'll know.", path: "/admin/people" });
    return say({ ok: true });
  } catch (err) {
    return failed("nudging", err);
  }
}
