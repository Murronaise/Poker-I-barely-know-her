// Admin-tunable auto-confirm settings: how many "yes" votes lock a game night
// in (the quorum), and how many days ahead the daily cron looks (the window).
//
// Stored as one row in `app_settings` (key "auto_confirm", see
// supabase/migrations/20261215_app_settings.sql). Until that migration is
// applied — or if the row is missing or malformed — every reader gets the
// built-in defaults, so nothing changes until Toby actually saves a value.
// Loading never throws.

import type { SupabaseClient } from "@supabase/supabase-js";
import { createSupabaseServiceClient } from "@/lib/supabase/service";
import { AUTO_CONFIRM_WINDOW_DAYS } from "@/lib/auto-confirm";
import { DEFAULT_MIN_PLAYERS } from "@/lib/polls";

export type AutoConfirmSettings = { quorum: number; windowDays: number };

export const AUTO_CONFIRM_SETTINGS_KEY = "auto_confirm";

export const AUTO_CONFIRM_DEFAULTS: AutoConfirmSettings = {
  quorum: DEFAULT_MIN_PLAYERS,
  windowDays: AUTO_CONFIRM_WINDOW_DAYS,
};

/** Sensible limits so a typo can't make auto-confirm fire on 1 vote or never. */
export const QUORUM_RANGE = { min: 2, max: 20 } as const;
export const WINDOW_RANGE = { min: 1, max: 30 } as const;

function validInt(v: unknown, min: number, max: number): v is number {
  return typeof v === "number" && Number.isInteger(v) && v >= min && v <= max;
}

/** Whole numbers inside the allowed range, or null. */
export function validateAutoConfirmSettings(raw: unknown): AutoConfirmSettings | null {
  if (!raw || typeof raw !== "object") return null;
  const { quorum, windowDays } = raw as Record<string, unknown>;
  if (!validInt(quorum, QUORUM_RANGE.min, QUORUM_RANGE.max)) return null;
  if (!validInt(windowDays, WINDOW_RANGE.min, WINDOW_RANGE.max)) return null;
  return { quorum, windowDays };
}

/** Stored value → settings, field by field, falling back to the defaults. */
export function resolveAutoConfirmSettings(raw: unknown): AutoConfirmSettings {
  const obj = raw && typeof raw === "object" ? (raw as Record<string, unknown>) : {};
  return {
    quorum: validInt(obj.quorum, QUORUM_RANGE.min, QUORUM_RANGE.max)
      ? obj.quorum
      : AUTO_CONFIRM_DEFAULTS.quorum,
    windowDays: validInt(obj.windowDays, WINDOW_RANGE.min, WINDOW_RANGE.max)
      ? obj.windowDays
      : AUTO_CONFIRM_DEFAULTS.windowDays,
  };
}

export type AutoConfirmSettingsLoad = {
  settings: AutoConfirmSettings;
  /** false when the settings table isn't set up yet (or couldn't be read). */
  available: boolean;
};

/** Reads the saved settings (service-role client; pass one in or let it make one). */
export async function loadAutoConfirmSettingsStatus(sb?: SupabaseClient): Promise<AutoConfirmSettingsLoad> {
  try {
    const client = sb ?? createSupabaseServiceClient();
    const { data, error } = await client
      .from("app_settings")
      .select("value")
      .eq("key", AUTO_CONFIRM_SETTINGS_KEY)
      .maybeSingle();
    if (error) {
      console.error("[auto-confirm-settings] read failed, using defaults:", error.message);
      return { settings: AUTO_CONFIRM_DEFAULTS, available: false };
    }
    return { settings: resolveAutoConfirmSettings(data?.value), available: true };
  } catch (err) {
    console.error("[auto-confirm-settings] read failed, using defaults:", err instanceof Error ? err.message : err);
    return { settings: AUTO_CONFIRM_DEFAULTS, available: false };
  }
}

export async function loadAutoConfirmSettings(sb?: SupabaseClient): Promise<AutoConfirmSettings> {
  return (await loadAutoConfirmSettingsStatus(sb)).settings;
}

/** For anything that sends alerts by the rule: a failed read throws rather than passing for the defaults. */
export async function loadAutoConfirmSettingsOrThrow(sb: SupabaseClient): Promise<AutoConfirmSettings> {
  const { settings, available } = await loadAutoConfirmSettingsStatus(sb);
  if (!available) throw new Error("reading the rule for locking in nights failed");
  return settings;
}

/** Saves validated settings. Returns an error message, or null on success. */
export async function saveAutoConfirmSettings(
  sb: SupabaseClient,
  settings: AutoConfirmSettings,
): Promise<string | null> {
  const { error } = await sb.from("app_settings").upsert(
    { key: AUTO_CONFIRM_SETTINGS_KEY, value: settings, updated_at: new Date().toISOString() },
    { onConflict: "group_id,key" },
  );
  return error ? error.message : null;
}
