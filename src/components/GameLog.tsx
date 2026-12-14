"use client";

import { useEffect, useState } from "react";
import { History } from "lucide-react";
import CollapsibleSection from "@/components/CollapsibleSection";
import { formatMoneyPence } from "@/lib/money";
import { describeGameEventRow, type GameEventRow } from "@/lib/game-events-db";

/**
 * Backlog item B10: a read-only, collapsible "Game log" on the game history
 * page — approved mockup: https://claude.ai/artifact/QGSQd3V9owtzdhdXLcjg6M
 * (originally titled "Rebuy & bust log"; renamed once confirmed chip-exchange
 * requests started showing up in the same feed — see chip-requests.ts).
 *
 * Renders nothing when there's no log to show: an older game saved before
 * this shipped, or any environment where the `game_events` migration hasn't
 * been applied yet (see supabase/migrations/20261213_game_events.sql). The
 * caller (the game history page) always passes whatever
 * `fetchGameEventLog` returned — possibly `[]` — and this component decides
 * whether that's worth a card at all.
 */
export default function GameLog({ rows }: { rows: GameEventRow[] }) {
  // Timestamps are rendered in the viewer's own local time (per the design:
  // "local to whoever's viewing is fine"). Computed at mount, not during
  // SSR, so a server running in a different time zone than the viewer's
  // browser never causes a hydration mismatch — same trick
  // GameHistoryDetails.tsx uses for its "Xm ago" payment timestamps.
  const [mounted, setMounted] = useState(false);
  useEffect(() => {
    const t = setTimeout(() => setMounted(true), 0);
    return () => clearTimeout(t);
  }, []);

  const items = rows
    .map((row) => ({ row, desc: describeGameEventRow(row, rows) }))
    .filter(
      (x): x is { row: GameEventRow; desc: NonNullable<ReturnType<typeof describeGameEventRow>> } =>
        x.desc !== null,
    );

  if (items.length === 0) return null;

  const hhmm = (iso: string) => {
    if (!mounted) return "··:··";
    const d = new Date(iso);
    return `${d.getHours().toString().padStart(2, "0")}:${d.getMinutes().toString().padStart(2, "0")}`;
  };

  return (
    <CollapsibleSection
      title="Game log"
      icon={<History className="text-[#39FF14]" size={18} />}
      className="mb-4"
    >
      <div className="flex flex-col gap-1.5">
        {items.map(({ row, desc }) => (
          <div
            key={row.id}
            className={`flex items-center gap-3 px-2 py-1.5 rounded-lg hover:bg-white/5 ${
              desc.dimmed ? "opacity-50" : ""
            }`}
          >
            <span className="text-[11px] font-mono text-white/30 tabular-nums w-12 shrink-0">
              {hhmm(row.occurred_at)}
            </span>
            <span className={`text-sm flex-1 ${desc.dimmed ? "italic" : ""}`}>
              <span className="font-bold">{desc.boldText}</span>
              {desc.suffix}
            </span>
            {desc.amountPence !== null && (
              <span
                className={`text-sm font-bold tabular-nums shrink-0 ${
                  desc.amountColor === "red" ? "text-red-400" : "text-[#39FF14]"
                }`}
              >
                {desc.signPrefix}
                {formatMoneyPence(desc.amountPence)}
              </span>
            )}
          </div>
        ))}
      </div>
    </CollapsibleSection>
  );
}
