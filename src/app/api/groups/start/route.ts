// POST /api/groups/start   { name, colour, emblem, venue, days, currency, buyIn, host, players, code }
// Whoever starts it is its host. While it's being tried out it needs a code from the app's owner.

import { after } from "next/server";
import { checkStart } from "@/lib/groups/joining";
import { failed, peopleChanged, requireLogin, say, sayNo, startGroup } from "@/lib/groups/joining-db";

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  const who = await requireLogin(req);
  if (who.no) return who.no;
  const checked = checkStart(await req.json().catch(() => null));
  if (checked.wrong !== undefined) return say({ ok: false, error: checked.wrong }, 400);
  try {
    const made = await startGroup(who.userId, checked.start);
    if (made.no) return sayNo(made.no);
    after(peopleChanged);
    return say({ ok: true, code: made.link, join: made.join });
  } catch (err) {
    return failed("starting a group", err);
  }
}
