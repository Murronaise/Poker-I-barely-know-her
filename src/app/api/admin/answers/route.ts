// Hosts only: everyone there is to answer for (GET), and saving what one of
// them said (POST). Behind the "Who's said what" sheet on Polls.

import { NextRequest, NextResponse } from "next/server";
import { revalidateTag } from "next/cache";
import { NEXT_GAME_TAG } from "@/lib/shared-data-tag";
import type { AnswerPerson } from "@/app/games/poll/answers";
import { loadAppPeople } from "@/lib/app-people";
import { recordAuditServer } from "@/lib/audit-log-server";
import { readChanges, saveAnswers } from "@/lib/host-answers";
import { inviteState } from "@/lib/invites";
import { todayIsoLondon } from "@/lib/push-sends";
import { createSupabaseServiceClient } from "@/lib/supabase/service";
import { GROUP_ONE } from "@/lib/groups/service";
import { requireHost } from "@/lib/groups/who";
import { validatePlayerName } from "@/lib/validation";

export const dynamic = "force-dynamic";

const reply = (status: number, body: object) => NextResponse.json(body, { status, headers: { "Cache-Control": "no-store" } });
const FAILED = "That didn't work. Try again in a minute.";

const whoIsAsking = () => requireHost("Only the host can add answers.");

export async function GET() {
  const who = await whoIsAsking();
  if (who.no) return who.no;
  try {
    const now = new Date();
    const people = await loadAppPeople(who.group.id);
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
  if (who.no) return who.no;

  const body = await req.json().catch(() => null);
  const playerName = typeof body?.playerName === "string" ? body.playerName.trim() : "";
  const problem = validatePlayerName(playerName);
  if (problem) return reply(400, { ok: false, error: problem });
  const changes = readChanges(body?.answers);
  if (!changes) return reply(400, { ok: false, error: FAILED });

  try {
    // Answering for somebody with no login makes them one, and that puts them in Toby's group.
    const logins = who.group.id === GROUP_ONE ? createSupabaseServiceClient() : null;
    const saved = await saveAnswers(who.sb, { playerName, hostId: who.userId, changes, today: todayIsoLondon() }, logins);
    if (!saved.ok) return reply(saved.status, { ok: false, error: saved.error });
    revalidateTag(NEXT_GAME_TAG, { expire: 0 });
    await recordAuditServer(who.sb, { id: who.userId }, "player", saved.playerName, body.undo === true ? "undo_answers" : "add_answers", {
      player_name: saved.playerName,
      answers: changes.map((c) => ({ night: saved.dates[c.optionId], before: c.seen?.response ?? null, after: c.response })),
    });
    return reply(200, { ok: true, userId: saved.userId, playerName: saved.playerName, rsvps: saved.rsvps });
  } catch (err) {
    console.error("[admin/answers] couldn't save", err);
    return reply(500, { ok: false, error: FAILED });
  }
}
