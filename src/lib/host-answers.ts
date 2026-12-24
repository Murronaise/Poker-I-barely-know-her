// Answers a host adds for someone else: "Ben says he's in" (5.10). Server only.
// People can only write their own votes, so these go in with the service role,
// and `added_by` remembers which host it was.

import type { SupabaseClient } from "@supabase/supabase-js";
import { loginToAnswerFor } from "@/lib/invites";
import { noteChanges } from "@/lib/night-changes";
import type { Rsvp, RsvpResponse } from "@/lib/polls";

/** One person's answer for one night. `addedBy` is the host who added it, or null if it's their own vote. */
export type Answer = { response: RsvpResponse; addedBy: string | null };
export type AnswerChange = {
  optionId: string;
  /** What the host was looking at. If that's no longer what's there, nothing's changed. */
  seen: Answer | null;
  /** The new answer. Null takes it away. */
  response: RsvpResponse | null;
  /** Only sent by Undo, to put an answer back as whoever's it was. */
  addedBy?: string | null;
};

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const MAX_NIGHTS = 7;
const isId = (v: unknown): v is string => typeof v === "string" && UUID.test(v);
const isResponse = (v: unknown): v is RsvpResponse => v === "yes" || v === "maybe" || v === "no";

/** What the browser sent, checked. Null if any of it isn't right. */
export function readChanges(raw: unknown): AnswerChange[] | null {
  if (!Array.isArray(raw) || raw.length === 0 || raw.length > MAX_NIGHTS) return null;
  const out: AnswerChange[] = [];
  for (const item of raw as Partial<AnswerChange>[]) {
    const seen = item?.seen;
    if (!isId(item?.optionId) || out.some((c) => c.optionId === item.optionId)) return null;
    if (item.response !== null && !isResponse(item.response)) return null;
    if (seen !== null && !(isResponse(seen?.response) && (seen.addedBy === null || isId(seen.addedBy)))) return null;
    if (item.addedBy !== undefined && item.addedBy !== null && !isId(item.addedBy)) return null;
    out.push({
      optionId: item.optionId,
      response: item.response,
      seen: seen && { response: seen.response, addedBy: seen.addedBy },
      ...(item.addedBy === undefined ? {} : { addedBy: item.addedBy }),
    });
  }
  return out;
}

type Saved = { ok: true; userId: string; playerName: string; rsvps: Rsvp[]; dates: Record<string, string> };
type Refused = { ok: false; status: number; error: string };

export async function saveAnswers(
  sb: SupabaseClient,
  { playerName, hostId, changes, today }: { playerName: string; hostId: string; changes: AnswerChange[]; today: string },
  /** Makes logins. Without it, only people who've got one can be answered for. */
  logins: SupabaseClient | null = sb,
): Promise<Saved | Refused> {
  const ids = changes.map((c) => c.optionId);
  const found = await sb.from("poll_options").select("id, poll_id, game_date").in("id", ids);
  if (found.error) throw new Error(`reading the nights failed: ${found.error.message}`);
  const nights = new Map((found.data as { id: string; poll_id: string; game_date: string }[]).map((n) => [n.id, n]));
  if (nights.size !== ids.length) return { ok: false, status: 404, error: "That night isn't in the calendar any more." };
  if ([...nights.values()].some((n) => n.game_date < today)) return { ok: false, status: 410, error: "That night's already been." };

  const theirs = await loginToAnswerFor(sb, playerName, logins);
  if (!theirs) return { ok: false, status: 409, error: `${playerName} needs to be on the app before you can answer for them.` };
  const { userId, playerName: name } = theirs;
  const votes = await sb.from("rsvps").select("*").eq("user_id", userId).in("poll_option_id", ids);
  if (votes.error) throw new Error(`reading their votes failed: ${votes.error.message}`);
  const there = new Map((votes.data as Rsvp[]).map((r) => [r.poll_option_id, r]));
  const asSeen = ({ optionId, seen }: AnswerChange) => {
    const now = there.get(optionId);
    return now ? seen?.response === now.response && seen.addedBy === (now.added_by ?? null) : seen === null;
  };
  if (!changes.every(asSeen)) return { ok: false, status: 409, error: `${name}'s answer changed while you were looking, so it's been left alone.` };

  const mine = userId === hostId;
  if (!mine && changes.some((c) => c.response === null && c.seen && !c.seen.addedBy)) {
    return { ok: false, status: 400, error: `That's ${name}'s own vote, so only they can take it away.` };
  }

  const keep = changes.filter((c) => c.response !== null);
  const drop = changes.filter((c) => c.response === null && c.seen).map((c) => c.optionId);
  let rsvps: Rsvp[] = [];
  if (keep.length > 0) {
    const saved = await sb.from("rsvps").upsert(
      keep.map((c) => ({
        poll_id: nights.get(c.optionId)!.poll_id,
        poll_option_id: c.optionId,
        user_id: userId,
        response: c.response,
        added_by: c.addedBy !== undefined ? c.addedBy : mine ? null : hostId,
      })),
      { onConflict: "poll_option_id,user_id" },
    ).select("*");
    if (saved.error) throw new Error(`saving the answer failed: ${saved.error.message}`);
    rsvps = saved.data as Rsvp[];
  }
  if (drop.length > 0) {
    const gone = await sb.from("rsvps").delete().eq("user_id", userId).in("poll_option_id", drop);
    if (gone.error) throw new Error(`taking the answer away failed: ${gone.error.message}`);
  }
  // A host pulling out themselves counts, so the other hosts are told. Answering for someone else doesn't.
  if (mine) await noteChanges(sb, userId, changes.map((c) => ({ optionId: c.optionId, before: there.get(c.optionId)?.response, after: c.response })));
  return { ok: true, userId, playerName: name, rsvps, dates: Object.fromEntries([...nights].map(([id, n]) => [id, n.game_date])) };
}
