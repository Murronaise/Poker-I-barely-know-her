"use client";

// Per-player outstanding-balance tile, suitable for embedding on the
// profile page. Walks every historical session against the
// game_settlements table to compute "how much do you still owe / are you
// owed across the whole roster's history?".
//
// Renders nothing when the player is all-square or has no history — we
// don't want a "£0 outstanding" stub cluttering profiles for new accounts.

import { useEffect, useMemo, useState } from "react";
import Link from "@/lib/groups/nav";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";
import { aliasLedgerEntry } from "@/lib/alias-ledger-entry";
import { aliasMapFromPairs, canonicalisePlayerName } from "@/lib/player-aliases";
import {
  loadAllSettlements,
  ledgersByBanker,
  formatLedgerPence,
  type BankerLedger,
  type LedgerEntry,
  type SettlementsByGame,
} from "@/lib/ledger";
import { type HistoricalGame } from "@/lib/historical-games";
import { fetchEffectiveGamesOrThrow } from "@/lib/game-store";
import LoadErrorNotice from "@/components/LoadErrorNotice";
import { Coins, Receipt } from "@/components/icons";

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

export default function PlayerOutstandingBalance({
  playerName,
  games,
  settlements,
  aliasPairs,
}: {
  playerName: string;
  games?: HistoricalGame[];
  /** When given together with `games` (e.g. from the server), nothing is
   *  fetched and the tile renders straight away. */
  settlements?: SettlementsByGame;
  /** Admin name merges, so debts under a merged name are counted too. */
  aliasPairs?: [string, string][];
}) {
  const [fetched, setFetched] = useState<Between[]>([]);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const haveProps = Boolean(games && settlements);

  useEffect(() => {
    if (haveProps) return;
    let cancelled = false;
    (async () => {
      try {
        const sb = createSupabaseBrowserClient();
        // Strict reads: a failed read must not look like "nobody has paid".
        const [loadedSettlements, fetchedGames] = await Promise.all([
          settlements ? Promise.resolve(settlements) : loadAllSettlements(sb, { throwOnError: true }),
          games ? Promise.resolve(games) : fetchEffectiveGamesOrThrow(sb),
        ]);
        if (cancelled) return;
        setFetched(openWith(ledgersByBanker(fetchedGames, loadedSettlements), playerName, aliasPairs));
        setFailed(false);
        setLoading(false);
      } catch (err) {
        if (cancelled) return;
        console.error("[outstanding-balance] load failed", err);
        setFailed(true);
        setLoading(false);
      }
    })();
    return () => { cancelled = true; };
  }, [playerName, games, settlements, aliasPairs, haveProps, attempt]);

  const fromProps = useMemo(
    () => (games && settlements ? openWith(ledgersByBanker(games, settlements), playerName, aliasPairs) : []),
    [games, settlements, playerName, aliasPairs],
  );
  const open = haveProps ? fromProps : fetched;

  // Nothing for whoever holds the money (they're the hub) or for
  // genuinely-clean players. Loading and zero-balance both return nothing so
  // the layout doesn't jump.
  if (!haveProps && failed) {
    return (
      <LoadErrorNotice
        what="your running balance"
        className="mb-4"
        onRetry={() => { setFailed(false); setLoading(true); setAttempt((n) => n + 1); }}
      />
    );
  }
  if (!haveProps && loading) return null;
  return open.map((b) => <Tile key={b.banker} {...b} />);
}

function Tile({ banker, entry }: Between) {
  const owesAdmin = entry.outstandingPence < 0;
  const accent = owesAdmin
    ? "border-red-400/30 bg-red-400/5"
    : "border-[#7DFF62]/30 bg-[#7DFF62]/5";
  const labelColor = owesAdmin ? "text-red-400" : "text-[#7DFF62]";

  return (
    <section className={`rounded-2xl border ${accent} backdrop-blur-xl p-4 md:p-5 mb-4`}>
      <div className="flex items-center justify-between gap-3 flex-wrap">
        <div className="flex items-center gap-2 min-w-0">
          <div className={`p-1.5 rounded-lg bg-black/30 border border-white/10 shrink-0`}>
            <Coins size={14} className={labelColor} />
          </div>
          <h2 className="text-sm md:text-base font-black tracking-tight">
            Running balance
          </h2>
        </div>
        <p className={`text-2xl md:text-3xl font-black tabular-nums ${labelColor}`}>
          {formatLedgerPence(entry.outstandingPence)}
        </p>
      </div>
      <p className="mt-2 text-[15px] leading-snug text-white/70">
        {owesAdmin ? `${entry.displayName} owes ${banker}` : `${banker} owes ${entry.displayName}`} this
        {entry.unsettled.length === 1 ? " for one night." : `, with all ${entry.unsettled.length} nights added up.`}
      </p>

      {entry.unsettled.length > 0 && (
        <ul className="mt-3 pt-3 border-t border-white/5 grid grid-cols-1 sm:grid-cols-2 gap-1.5">
          {entry.unsettled.slice(0, 6).map((s) => (
            <li key={s.gameId}>
              <Link
                href={`/games/history/${s.gameId}`}
                className="flex items-center justify-between gap-2 min-h-11 text-[15px] text-white/70 hover:text-white hover:bg-white/5 rounded-lg px-2 transition-colors group"
              >
                <span className="inline-flex items-center gap-1.5 min-w-0">
                  <Receipt size={15} className="opacity-50 shrink-0" />
                  <span className="truncate">{s.date}</span>
                </span>
                <span className={`font-bold tabular-nums shrink-0 ${s.pence < 0 ? "text-red-400" : "text-[#7DFF62]"}`}>
                  {formatLedgerPence(s.pence)}
                </span>
              </Link>
            </li>
          ))}
          {entry.unsettled.length > 6 && (
            <li className="text-sm text-white/60 px-2 py-1 col-span-full">
              + {entry.unsettled.length - 6} more night
              {entry.unsettled.length - 6 === 1 ? "" : "s"} unsettled.
            </li>
          )}
        </ul>
      )}
    </section>
  );
}
