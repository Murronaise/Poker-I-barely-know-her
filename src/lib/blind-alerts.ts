// The blinds alert: a buzz when the blinds go up, for whoever asked at that game.
//
// The clock lives on the host's phone, which may be locked with everyone else's,
// so the saved copy can be a level or two behind. `blindsNow` works out where the
// clock has really got to, the same way the host's own phone does when it wakes.

import type { SupabaseClient } from "@supabase/supabase-js";
import { catchUpSchedule, levelAt, parseScheduleState } from "./blind-schedule";
import { clockTime } from "./format";
import type { LiveGameSnapshot } from "./live-game-store";
import { formatMoney } from "./money";
import { chipCount } from "./points-night";
import { sendPushToUsers } from "./push";

export const BLIND_ALERTS = "blind_alerts";

export type BlindsNow = {
  /** Different for every level, the same through a pause. */
  key: string;
  title: string;
  body: string;
  /** When this level runs out, or null while the clock's stopped. */
  dueAt: number | null;
};

export function blindsNow(s: LiveGameSnapshot, now: number): BlindsNow {
  const words = s.tournament || s.points ? chipCount : (n: number) => formatMoney(n, { short: true });
  const say = (level: number, sb: number, bb: number, rest: boolean, dueAt: number | null): BlindsNow => {
    const until = dueAt === null ? "" : ` until ${clockTime(new Date(dueAt).toISOString())}`;
    return rest
      ? { key: `${level}:break`, title: "Break time", body: dueAt === null ? "Back soon" : `Back at ${clockTime(new Date(dueAt).toISOString())}`, dueAt }
      : { key: `${level}:${sb}:${bb}`, title: `Blinds are up: ${words(sb)} / ${words(bb)}`, body: `Level ${level}${until}`, dueAt };
  };
  const { smallBlind, bigBlind, blindLevel } = s.blinds;
  const schedule = parseScheduleState(s.schedule);
  const rest = schedule !== null && levelAt(schedule.levels, schedule.index).isBreak === true;
  const endsAt = s.timer.endsAt ?? null;
  if (endsAt === null || endsAt > now) return say(blindLevel, smallBlind, bigBlind, rest, endsAt);
  if (!schedule) return { key: `${blindLevel}:over`, title: "That's the level done", body: "Time to put the blinds up", dueAt: null };
  const r = catchUpSchedule(schedule.levels, schedule.index, blindLevel, endsAt, now, s.timer.maxTime / 60);
  const last = r.steps[r.steps.length - 1]?.level;
  return last
    ? say(r.blindLevel, last.sb, last.bb, last.isBreak === true, r.endsAt)
    : say(blindLevel, smallBlind, bigBlind, rest, r.endsAt);
}

const iso = (ms: number | null) => (ms === null ? null : new Date(ms).toISOString());

type LiveRow = { id: string; state: LiveGameSnapshot; updated_at: string };

/** Start or stop the alert for one person at one game. False when there's no such game going. */
export async function followBlinds(sb: SupabaseClient, gameId: string, userId: string, on: boolean, now = Date.now()): Promise<boolean> {
  if (!on) {
    const { error } = await sb.from(BLIND_ALERTS).delete().eq("game_id", gameId).eq("user_id", userId);
    if (error) throw new Error(error.message);
    return true;
  }
  const { data, error } = await sb.from("live_games").select("id, state, updated_at").eq("id", gameId).maybeSingle();
  if (error) throw new Error(error.message);
  if (!data) return false;
  const game = data as LiveRow;
  const at = blindsNow(game.state, now);
  // They can see this level already, so the first buzz is the next one.
  const { error: saving } = await sb
    .from(BLIND_ALERTS)
    .upsert({ game_id: gameId, user_id: userId, last_key: at.key, due_at: iso(at.dueAt), seen_at: game.updated_at, asked_at: iso(now) }, { onConflict: "game_id,user_id" });
  if (saving) throw new Error(saving.message);
  return true;
}

/** Look at every followed game, and tell people about a level they haven't heard about. */
export async function checkBlindAlerts(sb: SupabaseClient, now = Date.now()): Promise<{ told: number; errors: string[] }> {
  const errors: string[] = [];
  let told = 0;
  const { data: asked, error } = await sb.from(BLIND_ALERTS).select("game_id").gt("asked_at", iso(now - 86_400_000));
  if (error) throw new Error(error.message);
  const ids = [...new Set(((asked ?? []) as { game_id: string }[]).map((a) => a.game_id))];
  if (ids.length === 0) return { told, errors };
  const { data: games, error: loading } = await sb.from("live_games").select("id, state, updated_at").in("id", ids);
  if (loading) throw new Error(loading.message);

  for (const game of (games ?? []) as LiveRow[]) {
    try {
      const at = blindsNow(game.state, now);
      // Marked before sending, and only where it's news: if two checks overlap, one of them finds nobody left to tell.
      const { data: news, error: marking } = await sb
        .from(BLIND_ALERTS)
        .update({ last_key: at.key })
        .eq("game_id", game.id)
        .neq("last_key", at.key)
        .select("user_id");
      if (marking) throw new Error(marking.message);
      const { error: noting } = await sb.from(BLIND_ALERTS).update({ due_at: iso(at.dueAt), seen_at: game.updated_at }).eq("game_id", game.id);
      if (noting) errors.push(`${game.id}: ${noting.message}`);
      const people = ((news ?? []) as { user_id: string }[]).map((n) => n.user_id);
      if (people.length === 0) continue;
      const sent = await sendPushToUsers(people, {
        title: at.title,
        body: at.body,
        url: "/",
        webUrl: `/games/${encodeURIComponent(game.id)}/watch`,
        tag: `blinds:${game.id}`,
        // Old news is worse than none: a phone that's off for a while shouldn't get it later.
        keepForSeconds: 120,
      });
      told += sent.sent;
      errors.push(...sent.errors);
    } catch (err) {
      errors.push(`${game.id}: ${err instanceof Error ? err.message : String(err)}`);
    }
  }
  return { told, errors };
}
