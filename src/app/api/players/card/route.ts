// A player's card in any group but Toby's: his are written straight to `players`.
//
// POST {name, avatarUrl?}   add somebody (hosts)
// PUT  {name, avatarUrl}    change a picture (your own, or anyone's if you're a host)

import { NextRequest, NextResponse } from "next/server";
import { revalidateTag } from "next/cache";
import { addCard, changeCard } from "@/lib/groups/member-card";
import { GROUP_ONE } from "@/lib/groups/service";
import { requireMember } from "@/lib/groups/who";
import { SHARED_DATA_TAG } from "@/lib/shared-data-tag";
import { validatePlayerName } from "@/lib/validation";

export const dynamic = "force-dynamic";

const reply = (status: number, body: object) => NextResponse.json(body, { status, headers: { "Cache-Control": "no-store" } });

/** Only a picture of ours. */
const isOurs = (url: string) => {
  try {
    const at = new URL(url);
    return at.origin === new URL(process.env.NEXT_PUBLIC_SUPABASE_URL!).origin && at.pathname.startsWith("/storage/v1/object/public/avatars/") && !at.search && !at.hash;
  } catch {
    return false;
  }
};

async function save(req: NextRequest, isNew: boolean) {
  const who = await requireMember();
  if (who.no) return who.no;
  if (who.group.id === GROUP_ONE) return reply(400, { ok: false, error: "That's not how this group's cards are saved." });
  if (!req.headers.get("content-type")?.startsWith("application/json")) return reply(415, { ok: false, error: "That didn't save. Try again." });
  const body = (await req.json().catch(() => null)) as { name?: unknown; avatarUrl?: unknown } | null;
  const name = typeof body?.name === "string" ? body.name.trim() : "";
  const problem = validatePlayerName(name);
  if (problem) return reply(400, { ok: false, error: problem });
  const picture = body?.avatarUrl ?? null;
  if (picture !== null && !(typeof picture === "string" && isOurs(picture))) return reply(400, { ok: false, error: "That photo didn't work. Try another." });
  const saved = await (isNew ? addCard : changeCard)(who, name, { avatar_url: picture });
  if (!saved.ok) return reply(saved.status, { ok: false, error: saved.error });
  revalidateTag(SHARED_DATA_TAG, { expire: 0 });
  return reply(200, { ok: true });
}

export const POST = (req: NextRequest) => save(req, true);
export const PUT = (req: NextRequest) => save(req, false);
