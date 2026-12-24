// GET /api/groups/mine   The groups you're in, for the switcher.

import { failed, groupsOf, requireLogin, say } from "@/lib/groups/joining-db";

export const dynamic = "force-dynamic";

export async function GET() {
  const who = await requireLogin();
  if (who.no) return who.no;
  try {
    return say({ ok: true, groups: await groupsOf(who.userId) });
  } catch (err) {
    return failed("listing groups", err);
  }
}
