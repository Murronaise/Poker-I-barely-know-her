// Backlog A4: full-database backup export.
//
// Produces one ZIP file containing one CSV per table, covering every row
// and every column of the tables that hold real history — games, players,
// payments, polls. This is a disaster-recovery backup, not a curated
// report, so it's deliberately a plain `SELECT *` per table rather than a
// shaped/joined view. `site_visits` is left out on purpose (noisy, not
// valuable history) and there's nothing else outside the tables below.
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
  "players",
  "users",
  "game_settlements",
  "polls",
  "poll_options",
  "rsvps",
] as const;

export type BackupTable = (typeof BACKUP_TABLES)[number];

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

/** Fetches every row of one table. Paginated so large tables aren't truncated. */
async function fetchAllRows(
  sb: SupabaseClient,
  table: BackupTable,
): Promise<Record<string, unknown>[]> {
  const PAGE_SIZE = 1000;
  const out: Record<string, unknown>[] = [];
  for (let from = 0; ; from += PAGE_SIZE) {
    const { data, error } = await sb
      .from(table)
      .select("*")
      .range(from, from + PAGE_SIZE - 1);
    if (error) {
      throw new Error(`fetching ${table}: ${error.message}`);
    }
    const rows = (data ?? []) as Record<string, unknown>[];
    out.push(...rows);
    if (rows.length < PAGE_SIZE) break;
  }
  return out;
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
 * table archive, returned as a Buffer ready to serve or upload.
 */
export async function buildBackupZip(sb: SupabaseClient): Promise<Buffer> {
  const zip = new JSZip();
  for (const table of BACKUP_TABLES) {
    const rows = await fetchAllRows(sb, table);
    zip.file(`${table}.csv`, rowsToCsv(rows));
  }
  return zip.generateAsync({ type: "nodebuffer", compression: "DEFLATE" });
}
