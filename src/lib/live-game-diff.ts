// Per-player differences between two live-game snapshots — backlog B5's
// second half: the "Load latest / Keep mine" conflict prompt used to just
// say "this was changed elsewhere" with no idea what would actually be
// thrown away. This turns two LiveGameSnapshots into short, named lines so
// the admin can see before picking.

import type { LiveGameSnapshot } from "./live-game-store";
import { formatMoney } from "./money";

export type LiveGameDiffLine = { player: string; detail: string };

const fmtCashOut = (v: number | null): string => (v === null ? "still playing" : formatMoney(v));

/**
 * Compares player rosters and each player's buy-in/cash-out between the
 * screen's own unsaved snapshot and the other device's current one.
 * Case-insensitive name matching, same as the rest of the live-game code.
 * Silent on anything that matches — only differences are reported.
 */
export function summarizeLiveGameDiff(
  local: LiveGameSnapshot,
  remote: LiveGameSnapshot,
): LiveGameDiffLine[] {
  const byName = (list: LiveGameSnapshot["players"]) =>
    new Map(list.map((p) => [p.name.toLowerCase(), p] as const));
  const localByName = byName(local.players);
  const remoteByName = byName(remote.players);
  const names = new Set([...localByName.keys(), ...remoteByName.keys()]);

  const lines: LiveGameDiffLine[] = [];
  for (const key of names) {
    const a = localByName.get(key);
    const b = remoteByName.get(key);
    const player = (a ?? b)!.name;

    if (!a) {
      lines.push({ player, detail: "only on the other device" });
      continue;
    }
    if (!b) {
      lines.push({ player, detail: "only on this screen" });
      continue;
    }

    const parts: string[] = [];
    if (a.buyIn !== b.buyIn) {
      parts.push(`buy-in ${formatMoney(a.buyIn)} here, ${formatMoney(b.buyIn)} there`);
    }
    if (a.cashOut !== b.cashOut) {
      parts.push(`cash-out ${fmtCashOut(a.cashOut)} here, ${fmtCashOut(b.cashOut)} there`);
    }
    if (parts.length > 0) lines.push({ player, detail: parts.join("; ") });
  }
  return lines;
}
