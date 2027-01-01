"use client";

import { Brass, ChevronDown } from "@/components/icons";
import { ROW, RowWords } from "@/components/vault/Row";
import { clockTime } from "@/lib/format";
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
  const items = rows
    .map((row) => ({ row, desc: describeGameEventRow(row, rows) }))
    .filter(
      (x): x is { row: GameEventRow; desc: NonNullable<ReturnType<typeof describeGameEventRow>> } =>
        x.desc !== null,
    );

  if (items.length === 0) return null;

  return (
    <details className="group mt-6">
      <summary className={`${ROW} cursor-pointer list-none [&::-webkit-details-marker]:hidden`}>
        <Brass name="log" size={27} />
        <RowWords title="Game log" detail="Every buy-in, rebuy and bust, in order" />
        <ChevronDown size={20} aria-hidden="true" className="shrink-0 text-[#C9C4B8] transition-transform group-open:rotate-180" />
      </summary>
      <div className="flex flex-col py-1.5">
        {items.map(({ row, desc }) => (
          <div
            key={row.id}
            className={`flex items-center gap-3 py-1.5 ${
              desc.dimmed ? "opacity-60" : ""
            }`}
          >
            <span className="text-[14.5px] text-[#C9C4B8] w-16 shrink-0">
              {clockTime(row.occurred_at)}
            </span>
            <span className={`text-[15px] leading-snug flex-1 ${desc.dimmed ? "italic" : ""}`}>
              <span className="font-bold">{desc.boldText}</span>
              {desc.suffix}
            </span>
            {desc.amountPence !== null && (
              <span
                className={`text-[15px] font-bold shrink-0 ${
                  desc.amountColor === "red" ? "text-red-400" : "text-[#7DFF62]"
                }`}
              >
                {desc.signPrefix}
                {formatMoneyPence(desc.amountPence)}
              </span>
            )}
          </div>
        ))}
      </div>
    </details>
  );
}
