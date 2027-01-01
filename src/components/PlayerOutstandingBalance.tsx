"use client";

// What a player still owes or is owed, on their page: every night that isn't settled, added up against whoever
// held the money. Nothing when they're all square.

import { useMemo } from "react";
import Link from "@/lib/groups/nav";
import { ChevronRight } from "@/components/icons";
import { aliasLedgerEntry } from "@/lib/alias-ledger-entry";
import { aliasMapFromPairs, canonicalisePlayerName } from "@/lib/player-aliases";
import { ledgersByBanker, formatLedgerPence, type BankerLedger, type LedgerEntry, type SettlementsByGame } from "@/lib/ledger";
import { formatMoneyPence } from "@/lib/money";
import { type HistoricalGame } from "@/lib/historical-games";

type Between = { banker: string; entry: LedgerEntry };

/** What this player has open with each person who's held the money. Nothing with themselves. */
function openWith(ledgers: BankerLedger[], playerName: string, aliasPairs: [string, string][] = []): Between[] {
  const aliases = aliasMapFromPairs(aliasPairs);
  const who = (name: string) => canonicalisePlayerName(name, aliases).toLowerCase();
  return ledgers.flatMap(({ banker, ledger }) => {
    if (who(banker) === who(playerName)) return [];
    const entry = aliasLedgerEntry(ledger, playerName, aliases);
    return entry && Math.abs(entry.outstandingPence) >= 0.5 ? [{ banker, entry }] : [];
  });
}

/** How many nights are listed before "and 3 more". */
const LISTED = 6;

export default function PlayerOutstandingBalance({
  playerName,
  games,
  settlements,
  aliasPairs,
}: {
  playerName: string;
  games: HistoricalGame[];
  settlements: SettlementsByGame;
  /** Admin name merges, so debts under a merged name are counted too. */
  aliasPairs?: [string, string][];
}) {
  const open = useMemo(() => openWith(ledgersByBanker(games, settlements), playerName, aliasPairs), [games, settlements, playerName, aliasPairs]);
  return open.map(({ banker, entry }) => {
    const owes = entry.outstandingPence < 0;
    const nights = entry.unsettled;
    return (
      <section key={banker} aria-label="Running balance" className="mt-3 px-5">
        <p className="text-center text-[17px] font-bold text-[#FF9F2E]">
          {owes ? `${entry.displayName} owes ${banker}` : `${banker} owes ${entry.displayName}`} {formatMoneyPence(Math.abs(entry.outstandingPence))}
        </p>
        {nights.length > 0 && <p className="text-center text-[14.5px] text-[#C9C4B8]">{nights.length === 1 ? "From one night" : `From ${nights.length} nights, all added up`}</p>}
        <ul className="mt-2 border-t border-white/[0.08]">
          {nights.slice(0, LISTED).map((s) => (
            <li key={s.gameId}>
              <Link href={`/games/history/${s.gameId}`} className="flex min-h-[46px] items-center justify-between gap-3 border-b border-white/[0.08] text-[15px]">
                <span className="min-w-0 truncate">{s.date}</span>
                <span className="flex shrink-0 items-center gap-1 font-bold">
                  <span className={s.pence < 0 ? "text-[#FF6F61]" : "text-[#7DFF62]"}>{formatLedgerPence(s.pence)}</span>
                  <ChevronRight size={16} aria-hidden="true" className="text-[#C9C4B8]" />
                </span>
              </Link>
            </li>
          ))}
        </ul>
        {nights.length > LISTED && (
          <p className="mt-2 text-[14.5px] text-[#C9C4B8]">
            And {nights.length - LISTED} more {nights.length - LISTED === 1 ? "night" : "nights"}.
          </p>
        )}
      </section>
    );
  });
}
