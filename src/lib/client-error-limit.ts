// Server-only: decides whether a reported page crash may reach admins' phones.
//
// /api/client-error is open to anyone, so the browser's own de-duping can't be
// relied on. Two limits, both kept in push_sends so every server instance
// shares them: one alert per distinct crash per UK day, and a daily cap across
// all crashes. If the table can't be read or written, no alert goes out.

import { createHash } from "node:crypto";
import type { SupabaseClient } from "@supabase/supabase-js";
import { claimPushSend, fetchPushSendRefs } from "./push-sends";

export const MAX_CRASH_ALERTS_PER_DAY = 10;

/** `day` is YYYY-MM-DD; `fingerprint` identifies the crash. */
export async function mayAlertCrash(
  sb: SupabaseClient,
  day: string,
  fingerprint: string,
): Promise<boolean> {
  const slots = Array.from({ length: MAX_CRASH_ALERTS_PER_DAY }, (_, i) => `${day}#${i + 1}`);
  const hash = createHash("sha256").update(fingerprint).digest("hex").slice(0, 24);
  const crashRef = `${day}:${hash}`;

  // Read first, so a flood of reports past the cap writes nothing at all.
  const used = await fetchPushSendRefs(sb, "client-error", [...slots, crashRef]);
  if (used.error || used.refs.has(crashRef)) return false;
  const free = slots.filter((s) => !used.refs.has(s));
  if (free.length === 0) return false;

  if ((await claimPushSend(sb, "client-error", crashRef)).status !== "claimed") return false;
  for (const slot of free) {
    const claim = await claimPushSend(sb, "client-error", slot);
    if (claim.status === "claimed") return true;
    if (claim.status === "error") return false;
  }
  return false;
}
