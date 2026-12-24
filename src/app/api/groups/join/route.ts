// POST /api/groups/join   { code, member } or { code, name }
//
// A name nobody's played under goes straight in. One that's played before waits
// for a host to say it's really them. Asking again while waiting just says how
// it's going, so the waiting page asks this too.

import { tidyCode } from "@/lib/groups/joining";
import { codeFor, failed, joinGroup, peopleChanged, requireLogin, say, sayNo, tell } from "@/lib/groups/joining-db";
import { isUuid } from "@/lib/uuid";

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  const who = await requireLogin(req);
  if (who.no) return who.no;
  const body = (await req.json().catch(() => null)) as { code?: unknown; member?: unknown; name?: unknown } | null;
  const code = tidyCode(typeof body?.code === "string" ? body.code : null);
  if (!code) return sayNo("code");
  const member = isUuid(body?.member) ? body.member : null;
  const name = typeof body?.name === "string" ? body.name.trim() : null;
  if (!member && !name) return sayNo("name");
  try {
    const done = await joinGroup(who.userId, code, member, member ? null : name);
    if (done.no) return sayNo(done.no);
    const group = done.group as string;
    if (done.in) {
      if (!done.already) {
        peopleChanged();
        await tell(group, "hosts", { title: `${done.name} has joined`, body: "They're in the group now.", path: "/admin/people" }, who.userId);
      }
      return say({ ok: true, in: true, group: codeFor(group, done.link as string) });
    }
    if (!done.again) await tell(group, "hosts", { title: `Is this ${done.name}?`, body: `Somebody wants to join as ${done.name}. Say yes or no.`, path: "/admin/people", tag: `join-${done.waiting}` });
    return say({ ok: true, waiting: true, name: done.name });
  } catch (err) {
    return failed("joining", err);
  }
}
