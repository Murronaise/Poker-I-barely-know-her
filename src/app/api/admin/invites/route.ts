// Makes a player's personal link and the WhatsApp message to send it in.

import { NextRequest, NextResponse } from "next/server";
import { recordAuditServer } from "@/lib/audit-log-server";
import { GROUP_ONE } from "@/lib/groups/service";
import { requireHost } from "@/lib/groups/who";
import { inviteMessage } from "@/lib/invite-words";
import { createInvite } from "@/lib/invites";
import { SITE_URL } from "@/lib/og";
import { aliasMapFromPairs, canonicalisePlayerName } from "@/lib/player-aliases";
import { getSharedData } from "@/lib/shared-data";
import { createSupabaseServiceClient } from "@/lib/supabase/service";
import { validatePlayerName } from "@/lib/validation";
import { nightsPlayed } from "@/lib/welcome-story";

export const dynamic = "force-dynamic";

const reply = (status: number, body: object) => NextResponse.json(body, { status, headers: { "Cache-Control": "no-store" } });

export async function POST(req: NextRequest) {
  const who = await requireHost("Only the host can send invites.");
  if (who.no) return who.no;

  const body = await req.json().catch(() => null);
  const asked = typeof body?.playerName === "string" ? body.playerName.trim() : "";
  const problem = validatePlayerName(asked);
  if (problem) return reply(400, { ok: false, error: problem });

  try {
    // Use the name their results are under, so their nights match up.
    const { statGames, aliasPairs } = await getSharedData(who.group.id);
    const known = canonicalisePlayerName(asked, aliasMapFromPairs(aliasPairs));
    const nights = nightsPlayed(statGames, known);
    const playerName = nights.at(-1)?.name ?? known;

    // Logins aren't a group's, so this looks past the wall. It's told which group, and keeps to it.
    const made = await createInvite(createSupabaseServiceClient(), { groupId: who.group.id, playerName, createdBy: who.userId, now: new Date() });
    if (!made.ok) return reply(made.status, { ok: false, error: made.error });

    await recordAuditServer(who.sb, { id: who.userId }, "player", made.playerName, "send_invite", { player_name: made.playerName });
    const url = `${SITE_URL}/in/${made.code}`;
    return reply(200, {
      ok: true, playerName: made.playerName, url, expiresAt: made.expiresAt,
      message: inviteMessage(made.playerName, nights.length, made.hasAccount, url, who.group.id === GROUP_ONE ? null : who.group.name),
    });
  } catch (err) {
    console.error("[admin/invites] failed", err);
    return reply(500, { ok: false, error: "That didn't work. Try again in a minute." });
  }
}
