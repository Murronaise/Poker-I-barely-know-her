// The timed jobs do every group, one at a time as far as each group's concerned:
// its own nights, people, money and settings, through its own wall. One group
// going wrong never stops the next.
//
// SERVER ONLY.

import type { SupabaseClient } from "@supabase/supabase-js";
import { createSupabaseServiceClient } from "../supabase/service";
import type { CronRunResult } from "../cron-run";
import { withGroup } from "./now";
import { createGroupClient, GROUP_ONE } from "./service";

export type GroupDone<T> = { groupId: string; result?: T; error?: string };

const AT_ONCE = 4;
const said = (err: unknown) => (err instanceof Error ? err.message : String((err as { message?: string } | null)?.message ?? err));

/** Every group that's still going, Toby's first. A closing one carries on until its week is up. */
async function everyGroup(now: Date): Promise<string[]> {
  const { data, error } = await createSupabaseServiceClient().from("groups").select("id, closes_at");
  if (error) throw new Error(`reading the groups: ${error.message}`);
  const going = (data as { id: string; closes_at: string | null }[]).filter((g) => !g.closes_at || new Date(g.closes_at) > now).map((g) => g.id);
  return going.sort((a, b) => Number(b === GROUP_ONE) - Number(a === GROUP_ONE) || a.localeCompare(b));
}

/** Runs `work` once for each group. `only` keeps it to those with something to do. */
export async function forEachGroup<T>(
  work: (sb: SupabaseClient, groupId: string) => Promise<T>,
  { only, now = new Date() }: { only?: Iterable<string>; now?: Date } = {},
): Promise<GroupDone<T>[]> {
  const wanted = only ? new Set(only) : null;
  if (wanted?.size === 0) return [];
  const groups = (await everyGroup(now)).filter((id) => !wanted || wanted.has(id));
  const done: GroupDone<T>[] = [];
  let next = 0;
  await Promise.all(
    Array.from({ length: Math.min(AT_ONCE, groups.length) }, async () => {
      while (next < groups.length) {
        const i = next++;
        const groupId = groups[i];
        try {
          done[i] = { groupId, result: await withGroup(groupId, () => work(createGroupClient(groupId), groupId)) };
        } catch (err) {
          console.error(`[every-group] ${groupId} failed`, err);
          done[i] = { groupId, error: said(err) };
        }
      }
    }),
  );
  return done;
}

/** Which groups have a drop-out to look at, or somebody following the blinds. The timers call often, so the rest aren't troubled. */
export async function groupsWaiting(what: "drop-outs" | "blinds", now: Date = new Date()): Promise<Set<string>> {
  const sb = createSupabaseServiceClient();
  const { data, error } = await (what === "drop-outs"
    ? sb.from("night_changes").select("group_id").lte("due_at", new Date(now.getTime() + 5_000).toISOString())
    : sb.from("blind_alerts").select("group_id").gt("asked_at", new Date(now.getTime() - 86_400_000).toISOString()));
  if (error) throw new Error(`seeing who's waiting: ${error.message}`);
  return new Set((data as { group_id: string }[]).map((r) => r.group_id));
}

/**
 * How a job went, for the app's owner. Theirs in full; for anybody else's group
 * only that something went wrong, as what went wrong can have names and money in it.
 */
export function howItWent<T>(done: GroupDone<T>[], judge: (result: T) => CronRunResult): CronRunResult {
  const wrong: string[] = [];
  let others = 0;
  for (const { groupId, result, error } of done) {
    const went = error !== undefined ? { ok: false, error } : judge(result as T);
    if (went.ok) continue;
    if (groupId === GROUP_ONE) wrong.push(went.error ?? "failed");
    else others++;
  }
  if (others > 0) wrong.push(`${others} other group${others === 1 ? "" : "s"} had a problem`);
  return wrong.length === 0 ? { ok: true } : { ok: false, error: wrong.join("; ") };
}

/** What a job says back when it's called: Toby's group's own, and how many others there were. */
export const forTheOwner = <T>(done: GroupDone<T>[]) => ({
  summary: done.find((d) => d.groupId === GROUP_ONE)?.result ?? null,
  otherGroups: done.filter((d) => d.groupId !== GROUP_ONE).length,
});
