// Makes a player's personal link and the WhatsApp message to send it in.

import { NextRequest, NextResponse } from "next/server";
import { recordAuditServer } from "@/lib/audit-log-server";
import { isAdminDb } from "@/lib/auth";
import { fetchEffectiveGames } from "@/lib/game-store";
import { createInvite, inviteMessage } from "@/lib/invites";
import { SITE_URL } from "@/lib/og";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { createSupabaseServiceClient } from "@/lib/supabase/service";
import { validatePlayerName } from "@/lib/validation";

export const dynamic = "force-dynamic";

const reply = (status: number, body: object) => NextResponse.json(body, { status, headers: { "Cache-Control": "no-store" } });

export async function POST(req: NextRequest) {
  const sb = await createSupabaseServerClient();
  const { data: auth } = await sb.auth.getUser();
  if (!auth.user) return reply(401, { ok: false, error: "Log in first." });
  if (!(await isAdminDb(sb, auth.user.email))) return reply(403, { ok: false, error: "Only the host can send invites." });

  const body = await req.json().catch(() => null);
  const asked = typeof body?.playerName === "string" ? body.playerName.trim() : "";
  const problem = validatePlayerName(asked);
  if (problem) return reply(400, { ok: false, error: problem });

  try {
    const { games } = await fetchEffectiveGames(sb);
    const same = (name: string) => name.trim().toLowerCase() === asked.toLowerCase();
    const theirs = games.filter((g) => g.players.some((p) => same(p.name)));
    // Spell it the way the results do, so their nights match up.
    const playerName = theirs[0]?.players.find((p) => same(p.name))?.name ?? asked;

    const made = await createInvite(createSupabaseServiceClient(), { playerName, createdBy: auth.user.id, now: new Date() });
    if (!made.ok) return reply(made.status, { ok: false, error: made.error });

    await recordAuditServer(sb, auth.user, "player", made.playerName, "send_invite", { player_name: made.playerName });
    const url = `${SITE_URL}/in/${made.code}`;
    return reply(200, {
      ok: true, playerName: made.playerName, url, expiresAt: made.expiresAt,
      message: inviteMessage(made.playerName, theirs.length, made.hasAccount, url),
    });
  } catch (err) {
    console.error("[admin/invites] failed", err);
    return reply(500, { ok: false, error: "That didn't work. Try again in a minute." });
  }
}
