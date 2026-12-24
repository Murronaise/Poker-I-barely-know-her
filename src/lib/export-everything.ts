// Backlog A4: full-database backup export.
//
// Produces one ZIP file containing one CSV per table, covering every row
// and every column of the tables that hold real history — games, players,
// payments, polls, notes, bets, logs. This is a disaster-recovery backup,
// not a curated report, so it's deliberately a plain `SELECT *` per table
// rather than a shaped/joined view. Left out on purpose: push tokens and
// web-push subscriptions (device secrets), `site_visits` (noisy), and the
// short-lived live_games, chip_count_requests and cron_runs.
//
// The weekly backup also adds the profile photo files (capped, best effort).
//
// Used by two call sites:
//   - the admin "Export everything" button (src/app/api/admin/export)
//   - the weekly backup cron (src/app/api/cron/weekly-backup), which
//     uploads the same zip to Supabase Storage instead of streaming it to
//     a browser.
// Both pass a service-role client so the export isn't limited by RLS.

import type { SupabaseClient } from "@supabase/supabase-js";
import JSZip from "jszip";

/** Every table backed up. Order controls the order of files in the zip. */
export const BACKUP_TABLES = [
  "games",
  "game_players",
  "points_nights",
  "players",
  "users",
  "game_settlements",
  "polls",
  "poll_options",
  "rsvps",
  "deleted_games",
  "audit_log",
  "game_events",
  "app_settings",
  "player_aliases",
  "payment_claims",
  "game_notes",
  "game_side_bets",
  "game_reactions",
  "game_photos",
  "feedback",
  "notification_preferences",
  "push_sends",
  // Skipped until 20261230_groups_groundwork.sql is applied.
  "groups",
  "group_members",
] as const;

export type BackupTable = (typeof BACKUP_TABLES)[number];

/** Each table's unique key, so paged reads can't repeat or skip rows. */
const ORDER_BY: Record<BackupTable, string[]> = {
  games: ["id"],
  game_players: ["game_id", "player_name"],
  points_nights: ["id"],
  players: ["name"],
  users: ["user_id"],
  game_settlements: ["game_id", "player_key"],
  polls: ["id"],
  poll_options: ["id"],
  rsvps: ["id"],
  deleted_games: ["game_id"],
  audit_log: ["id"],
  game_events: ["id"],
  app_settings: ["group_id", "key"],
  player_aliases: ["group_id", "alias_lower"],
  payment_claims: ["id"],
  game_notes: ["game_id"],
  game_side_bets: ["id"],
  game_reactions: ["game_id", "user_id", "emoji"],
  game_photos: ["id"],
  feedback: ["id"],
  notification_preferences: ["user_id"],
  push_sends: ["group_id", "kind", "ref"],
  groups: ["id"],
  group_members: ["id"],
};

/** Postgres / PostgREST "that table doesn't exist" (migration not applied). */
const MISSING_TABLE_CODES = new Set(["42P01", "PGRST205"]);
/** Postgres "that column doesn't exist". */
const MISSING_COLUMN_CODE = "42703";

/** One field as CSV: quoted (with doubled quotes) if it needs it. */
export function csvField(value: unknown): string {
  if (value === null || value === undefined) return "";
  let s: string;
  if (typeof value === "object") {
    // jsonb columns (e.g. notes/metadata blobs) come back as objects/arrays.
    s = JSON.stringify(value);
  } else {
    s = String(value);
  }
  if (/[",\n\r]/.test(s)) {
    s = `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

/** Turns an array of same-shaped row objects into a CSV string (header + rows). */
export function rowsToCsv(rows: Record<string, unknown>[]): string {
  if (rows.length === 0) return "";
  // Union of keys across all rows, in first-seen order — a table where an
  // early row happens to have a null jsonb column shouldn't lose a column
  // that a later row has.
  const columns: string[] = [];
  const seen = new Set<string>();
  for (const row of rows) {
    for (const key of Object.keys(row)) {
      if (!seen.has(key)) {
        seen.add(key);
        columns.push(key);
      }
    }
  }
  const lines = [columns.map(csvField).join(",")];
  for (const row of rows) {
    lines.push(columns.map((col) => csvField(row[col])).join(","));
  }
  return lines.join("\r\n") + "\r\n";
}

/**
 * Fetches every row of one table. Paginated so large tables aren't truncated.
 * Returns null if the table doesn't exist; any other failure throws.
 */
async function fetchAllRows(
  sb: SupabaseClient,
  table: BackupTable,
): Promise<Record<string, unknown>[] | null> {
  const PAGE_SIZE = 1000;
  const out: Record<string, unknown>[] = [];
  let order = ORDER_BY[table];
  for (let from = 0; ; ) {
    let query = sb.from(table).select("*");
    for (const column of order) query = query.order(column, { ascending: true });
    const { data, error } = await query.range(from, from + PAGE_SIZE - 1);
    if (error) {
      if (MISSING_TABLE_CODES.has(error.code)) return null;
      // An older schema without the ordering column: still back the rows up.
      if (error.code === MISSING_COLUMN_CODE && order.length > 0) {
        order = [];
        out.length = 0;
        from = 0;
        continue;
      }
      throw new Error(`fetching ${table}: ${error.message}`);
    }
    const rows = (data ?? []) as Record<string, unknown>[];
    out.push(...rows);
    if (rows.length < PAGE_SIZE) break;
    from += PAGE_SIZE;
  }
  return out;
}

export type AvatarLimits = { maxBytes: number; maxMs: number };

/** Keeps the zip well inside Storage's upload limit and the cron's run time. */
const AVATAR_LIMITS: AvatarLimits = { maxBytes: 20 * 1024 * 1024, maxMs: 20_000 };

/** `work`, or an error once `deadline` passes. */
async function before<T>(work: PromiseLike<T>, deadline: number): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      work,
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new Error("time limit reached")), Math.max(0, deadline - Date.now()));
      }),
    ]);
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Adds the profile photos under avatars/, newest first, until a cap is hit.
 * Never throws: anything left out is listed in avatars/_skipped.txt.
 */
async function addAvatarFiles(sb: SupabaseClient, zip: JSZip, limits: AvatarLimits): Promise<void> {
  const deadline = Date.now() + limits.maxMs;
  const skipped: string[] = [];
  let bytes = 0;
  try {
    const bucket = sb.storage.from("avatars");
    const PAGE_SIZE = 100;
    for (let offset = 0; ; offset += PAGE_SIZE) {
      const { data: files, error } = await before(
        bucket.list("", { limit: PAGE_SIZE, offset, sortBy: { column: "created_at", order: "desc" } }),
        deadline,
      );
      if (error) throw new Error(error.message);
      for (const file of files ?? []) {
        // Folders come back without an id.
        if (!file.id) continue;
        if (Date.now() >= deadline) {
          skipped.push(`${file.name}: time limit reached`);
          continue;
        }
        if (bytes + Number(file.metadata?.size ?? 0) > limits.maxBytes) {
          skipped.push(`${file.name}: size limit reached`);
          continue;
        }
        try {
          const { data: blob, error: downloadError } = await before(bucket.download(file.name), deadline);
          if (downloadError || !blob) throw new Error(downloadError?.message ?? "download failed");
          const content = await before(blob.arrayBuffer(), deadline);
          if (bytes + content.byteLength > limits.maxBytes) throw new Error("size limit reached");
          bytes += content.byteLength;
          // Already-compressed images: store them as they are.
          zip.file(`avatars/${file.name}`, content, { compression: "STORE" });
        } catch (err) {
          skipped.push(`${file.name}: ${err instanceof Error ? err.message : String(err)}`);
        }
      }
      if ((files ?? []).length < PAGE_SIZE || Date.now() >= deadline) break;
    }
  } catch (err) {
    console.error("[backup] avatar files", err);
    skipped.push(`Couldn't list every photo: ${err instanceof Error ? err.message : String(err)}`);
  }
  if (skipped.length > 0) zip.file("avatars/_skipped.txt", skipped.join("\r\n") + "\r\n");
}

/** Today's date as an ISO day (`YYYY-MM-DD`), used in the zip's filename. */
export function backupIsoDate(now: Date = new Date()): string {
  return now.toISOString().slice(0, 10);
}

export function backupFileName(now: Date = new Date()): string {
  return `poker-tracker-backup-${backupIsoDate(now)}.zip`;
}

/**
 * Fetches every row of every backup table and zips them into one CSV-per-
 * table archive, returned as a Buffer ready to serve or upload. Tables that
 * don't exist are listed in _missing_tables.txt instead of failing.
 */
export async function buildBackupZip(
  sb: SupabaseClient,
  options: { avatars?: boolean; avatarLimits?: AvatarLimits; feedback?: SupabaseClient | null } = {},
): Promise<Buffer> {
  const zip = new JSZip();
  const missing: string[] = [];
  for (const table of BACKUP_TABLES) {
    // What people have sent in is for the app's owner, not a group's hosts.
    const from = table === "feedback" && options.feedback !== undefined ? options.feedback : sb;
    if (!from) continue;
    const rows = await fetchAllRows(from, table);
    if (rows === null) missing.push(table);
    else zip.file(`${table}.csv`, rowsToCsv(rows));
  }
  if (missing.length > 0) {
    zip.file(
      "_missing_tables.txt",
      `These tables don't exist in the database, so they are not in this backup:\r\n${missing.join("\r\n")}\r\n`,
    );
  }
  if (options.avatars) await addAvatarFiles(sb, zip, options.avatarLimits ?? AVATAR_LIMITS);
  return zip.generateAsync({ type: "nodebuffer", compression: "DEFLATE" });
}
