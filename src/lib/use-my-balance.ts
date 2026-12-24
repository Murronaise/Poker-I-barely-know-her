"use client";

// Shared "what does the signed-in player owe/get owed" computation — used by
// the Account page's running-balance card (src/components/AccountBalance.tsx)
// and the Home dashboard's balance chip (src/components/home/BalanceChip.tsx),
// so both read the ledger the same way. Same pattern as the push-status
// refactor (src/lib/use-push-status.ts): pull the shared fetch + compute out
// of the one place it used to live, and have every consumer call this hook.
//
// Fetches settlements/payment-handles itself and combines them with a
// *strict* (throw-on-error) read of the games list via computeLedger
// (src/lib/ledger.ts). Money must never be derived from a fail-soft games
// read, so this always re-fetches with fetchEffectiveGamesOrThrow rather than
// trusting a `games` prop a caller might already have loaded.

import { bankerHere } from "@/lib/groups/settings";
import { useCallback, useEffect, useMemo, useState } from "react";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";
import { computeLedger, loadAllSettlements, type SettlementsByGame } from "@/lib/ledger";
import { type HistoricalGame } from "@/lib/historical-games";
import { clearGameStoreCache, fetchEffectiveGamesOrThrow } from "@/lib/game-store";
import { useComeBack } from "@/lib/use-come-back";
import { accountPlayerKeys } from "@/lib/account-roster-keys";
import {
  activeProviders,
  getHandlesFor,
  loadPaymentHandlesForPlayers,
  type PaymentHandles,
  type PaymentProvider,
} from "@/lib/payment-links";

export type MyBalanceRow = {
  gameId: string;
  date: string;
  location: string;
  playerName: string;
  pence: number;
};

export type MyBalance = {
  /** True until the first load settles (success or failure). */
  loading: boolean;
  loadFailed: boolean;
  retry: () => void;
  /** Per-unsettled-game breakdown, oldest first (same order AccountBalance renders). */
  rows: MyBalanceRow[];
  /** Signed total across every unsettled game, in pence. Negative = you owe. */
  total: number;
  owes: boolean;
  /** No rows, or |total| < 1p — "all square". */
  square: boolean;
  /** The host's payment handles, for tap-to-pay buttons. */
  handles: PaymentHandles;
  providers: PaymentProvider[];
  /** The signed-in account IS the host — balance doesn't apply to them. */
  isHost: boolean;
  /** Roster keys (player name + aliases) this account answers to. */
  keys: string[] | null;
  playerName: string | null;
  /** The host's player name — who you owe / who owes you. */
  hostName: string;
};

/**
 * `userId` may be null while the caller is still resolving who's signed in
 * (e.g. the Home chip, which has no userId prop to hand in) — the hook just
 * stays in its initial "loading" state until a real id arrives.
 */
export function useMyBalance(userId: string | null): MyBalance {
  const [keys, setKeys] = useState<string[] | null>(null);
  const [playerName, setPlayerName] = useState<string | null>(null);
  const [settlements, setSettlements] = useState<SettlementsByGame | null>(null);
  const [games, setGames] = useState<HistoricalGame[] | null>(null);
  const [loadFailed, setLoadFailed] = useState(false);
  const [hostHandles, setHostHandles] = useState<Map<string, PaymentHandles>>(new Map());

  const load = useCallback(async (again = false) => {
    if (!userId) return;
    const sb = createSupabaseBrowserClient();
    try {
      const [acct, settled, loadedGames, handles] = await Promise.all([
        accountPlayerKeys(sb, userId),
        loadAllSettlements(sb, { throwOnError: true }),
        fetchEffectiveGamesOrThrow(sb),
        loadPaymentHandlesForPlayers(sb, [bankerHere()]),
      ]);
      setKeys(acct.keys);
      setPlayerName(acct.playerName);
      setSettlements(settled);
      setGames(loadedGames);
      setHostHandles(handles);
      setLoadFailed(false);
    } catch (err) {
      console.error("[use-my-balance] load failed", err);
      // Bringing it up to date: what's already there is better than an error.
      if (!again) setLoadFailed(true);
    }
  }, [userId]);

  useComeBack(() => {
    clearGameStoreCache();
    void load(true);
  });

  const retry = useCallback(() => {
    setLoadFailed(false);
    void load();
  }, [load]);

  useEffect(() => {
    const t = setTimeout(() => { void load(); }, 0);
    return () => clearTimeout(t);
  }, [load]);

  const rows = useMemo<MyBalanceRow[]>(() => {
    if (!keys || !settlements || !games) return [];
    const ledger = computeLedger(games, settlements);
    const byId = new Map(games.map((g) => [g.id, g]));
    const out: MyBalanceRow[] = [];
    keys.forEach((k) => {
      const entry = ledger.get(k);
      if (!entry) return;
      entry.unsettled.forEach((s) => {
        out.push({
          gameId: s.gameId,
          date: s.date,
          location: byId.get(s.gameId)?.location ?? "",
          // Roster name as written in that game (may be an alias).
          playerName:
            byId.get(s.gameId)?.players.find((p) => p.name.toLowerCase() === k)?.name ??
            entry.displayName,
          pence: s.pence,
        });
      });
    });
    // Newest first, matching the games list order.
    const order = new Map(games.map((g, i) => [g.id, i]));
    return out.sort((a, b) => (order.get(a.gameId) ?? 0) - (order.get(b.gameId) ?? 0));
  }, [keys, settlements, games]);

  const isHost = playerName?.toLowerCase() === bankerHere().toLowerCase();
  const loading = !loadFailed && (games === null || keys === null || settlements === null);
  const total = rows.reduce((n, r) => n + r.pence, 0);
  const handles = getHandlesFor(hostHandles, bankerHere());
  const providers = activeProviders(handles);
  const owes = total < 0;
  const square = rows.length === 0 || Math.abs(total) < 1;

  return {
    loading,
    loadFailed,
    retry,
    rows,
    total,
    owes,
    square,
    handles,
    providers,
    isHost,
    keys,
    playerName,
    hostName: bankerHere(),
  };
}
