// POST /api/admin/group-settings   (hosts and co-hosts)
// Body: only what's being changed (see SettingsChange).
//
// If somebody else is going to hold the money, or pay for the food, the
// database writes the old name on every night so far as part of the same save,
// so debts people already have don't move (20270103_groups_settings.sql).

import { NextRequest, NextResponse } from "next/server";
import { revalidateTag } from "next/cache";
import { recordAuditServer } from "@/lib/audit-log-server";
import { GROUP_ONE } from "@/lib/groups/service";
import { checkChange } from "@/lib/groups/settings";
import { GROUP_SETTINGS_TAG, groupToEdit } from "@/lib/groups/settings-db";
import { requireHost } from "@/lib/groups/who";
import { SHARED_DATA_TAG } from "@/lib/shared-data";

export const dynamic = "force-dynamic";

const fail = (status: number, error: string) => NextResponse.json({ ok: false, error }, { status, headers: { "Cache-Control": "no-store" } });

export async function POST(req: NextRequest) {
  const who = await requireHost("Only a host can change these.");
  if (who.no) return who.no;

  const checked = checkChange(await req.json().catch(() => null));
  if (checked.wrong !== undefined) return fail(400, checked.wrong);
  const { name, open, colour, emblem, ...settings } = checked.change;

  if (open !== undefined) {
    // Toby's group stays open: its pages have no lock on them to turn.
    if (who.group.id === GROUP_ONE) return fail(400, "This group is always open to look at.");
    if (who.role !== "host") return fail(403, "Only the group's host can change who can look.");
  }

  try {
    const now = await groupToEdit(who.sb, who.group.id);
    // Somebody who's left since can't be kept on.
    const here = (id: string | undefined) => now.members.some((m) => m.id === id);
    const { banker, foodPayer, ...saved } = now.saved;
    const { error } = await who.sb.rpc("save_group_settings", {
      p_settings: { ...saved, ...(here(banker) ? { banker } : {}), ...(here(foodPayer) ? { foodPayer } : {}), ...settings },
      p_name: name ?? now.name,
      p_open: open ?? now.open,
    });
    if (error?.code === "23503") return fail(409, "They're not in the group any more. Refresh and pick somebody else.");
    if (error) throw error;
    if (colour || emblem) {
      const looks = await who.sb.from("groups").update({ ...(colour ? { colour } : {}), ...(emblem ? { emblem } : {}) }).eq("id", who.group.id);
      if (looks.error) throw looks.error;
    }
  } catch (err) {
    console.error("[admin/group-settings] save failed", err);
    return fail(500, "That didn't save. Try again in a minute.");
  }

  revalidateTag(GROUP_SETTINGS_TAG, { expire: 0 });
  // Who owes whom is worked out from these too.
  revalidateTag(SHARED_DATA_TAG, { expire: 0 });
  await recordAuditServer(who.sb, { id: who.userId }, "settings", who.group.id, "change", checked.change);
  return NextResponse.json({ ok: true }, { headers: { "Cache-Control": "no-store" } });
}
