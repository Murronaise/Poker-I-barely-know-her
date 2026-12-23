// Hosts only: everyone there is to answer for (GET), and saving what one of
// them said (POST). Behind the "Who's said what" sheet on Polls.

import { NextRequest, NextResponse } from "next/server";
import { revalidateTag } from "next/cache";
import { NEXT_GAME_TAG } from "@/lib/shared-data-tag";
import type { AnswerPerson } from "@/app/games/poll/answers";
import { loadAppPeople } from "@/lib/app-people";
import { recordAuditServer } from "@/lib/audit-log-server";
import { isAdminDb } from "@/lib/auth";
import { readChanges, saveAnswers } from "@/lib/host-answers";
import { inviteState } from "@/lib/invites";
import { todayIsoLondon } from "@/lib/push-sends";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { createSupabaseServiceClient } from "@/lib/supabase/service";
import { validatePlayerName } from "@/lib/validation";

export const dynamic = "force-dynamic";

const reply = (status: number, body: object) => NextResponse.json(body, { status, headers: { "Cache-Control": "no-store" } });
const FAILED = "That didn't work. Try again in a minute.";

async function whoIsAsking() {
  const sb = await createSupabaseServerClient();
  const { data } = await sb.auth.getUser();
  if (!data.user) return { refused: reply(401, { ok: false, error: "Log in first." }) };
  if (!(await isAdminDb(sb, data.user.email))) return { refused: reply(403, { ok: false, error: "Only the host can add answers." }) };
  return { sb, host: data.user };
}

export async function GET() {
  const who = await whoIsAsking();
  if (who.refused) return who.refused;
  try {
    const now = new Date();
    const people = await loadAppPeople(who.sb, createSupabaseServiceClient());
    return reply(200, {
      ok: true,
      people: people.map(({ name, photo, userId, onApp, regular, link }): AnswerPerson => ({
        name, photo, userId, onApp, regular, invited: !!link && inviteState(link, now) === "ready",
      })),
    });
  } catch (err) {
    console.error("[admin/answers] couldn't list the players", err);
    return reply(500, { ok: false, error: FAILED });
  }
}

export async function POST(req: NextRequest) {
  // Other sites can't send JSON here without the browser asking us first.
  if (!req.headers.get("content-type")?.startsWith("application/json")) return reply(415, { ok: false, error: FAILED });
  const who = await whoIsAsking();
  if (who.refused) return who.refused;

  const body = await req.json().catch(() => null);
  const playerName = typeof body?.playerName === "string" ? body.playerName.trim() : "";
  const problem = validatePlayerName(playerName);
  if (problem) return reply(400, { ok: false, error: problem });
  const changes = readChanges(body?.answers);
  if (!changes) return reply(400, { ok: false, error: FAILED });

  try {
    const saved = await saveAnswers(createSupabaseServiceClient(), { playerName, hostId: who.host.id, changes, today: todayIsoLondon() });
    if (!saved.ok) return reply(saved.status, { ok: false, error: saved.error });
    revalidateTag(NEXT_GAME_TAG, { expire: 0 });
    await recordAuditServer(who.sb, who.host, "player", saved.playerName, body.undo === true ? "undo_answers" : "add_answers", {
      player_name: saved.playerName,
      answers: changes.map((c) => ({ night: saved.dates[c.optionId], before: c.seen?.response ?? null, after: c.response })),
    });
    return reply(200, { ok: true, userId: saved.userId, playerName: saved.playerName, rsvps: saved.rsvps });
  } catch (err) {
    console.error("[admin/answers] couldn't save", err);
    return reply(500, { ok: false, error: FAILED });
  }
}
