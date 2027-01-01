"use client";

// Admin-only summary tile: total outstanding balances across every player,
// split into "they owe you" and "you owe them" so a glance gives the
// money-flow direction without doing maths. Renders nothing for
// non-admins (we still call the ledger fetch, but the result map is empty
// after RLS filtering, so the totals are zero and we suppress).

import { useEffect, useState } from "react";
import { ArrowDownLeft, ArrowUpRight, Wallet } from "@/components/icons";
import Link from "@/lib/groups/nav";
import { hostHere } from "@/lib/groups/settings";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";
import { lookupIsAdmin } from "@/lib/auth";
import { useRemembered } from "@/lib/use-remembered";
import { useSignedInUserCtx } from "@/components/home/SignedInUserContext";
import { formatMoneyPence as formatPence } from "@/lib/money";
import {
  ledgersByBanker,
  loadAllSettlements,
  moneyTotals,
} from "@/lib/ledger";
import { type HistoricalGame } from "@/lib/historical-games";
import { fetchEffectiveGamesOrThrow } from "@/lib/game-store";

type Totals = ReturnType<typeof moneyTotals> & {
  /** All of it goes through the host, so "you" is right. Otherwise somebody else holds it, or did. */
  hosts: boolean;
};

export default function AdminLedgerSummary({ games }: { games?: HistoricalGame[] }) {
  // We resolve admin client-side from the DB is_admin flag (same as NavBar /
  // games page). The signed-in email now comes from the shared
  // SignedInUserContext (resolved once for the whole Home page) instead of
  // this component calling getSignedInUser()/subscribing to auth changes on
  // its own; the refresh() fetch below is unchanged — only its trigger is.
  const { user } = useSignedInUserCtx();
  // Coming back to Home starts from the last totals, so the card has its space
  // from the start. Its figures stay hidden until they've been checked again:
  // someone may have paid since.
  const [totals, setTotals] = useRemembered<Totals | null>("open balances 2", null);
  const [checked, setChecked] = useState(false);

  useEffect(() => {
    let cancelled = false;
    const sb = createSupabaseBrowserClient();

    const resolveAdmin = (email?: string | null): Promise<boolean> =>
      lookupIsAdmin(sb, email);

    const refresh = async (email?: string | null) => {
      const admin = await resolveAdmin(email);
      if (cancelled) return;
      if (!admin) {
        setTotals(null);
        return;
      }
      const [settlements, finalGames] = await Promise.all([
        loadAllSettlements(sb, { throwOnError: true }),
        games ? Promise.resolve(games) : fetchEffectiveGamesOrThrow(sb),
      ]);
      if (cancelled) return;
      const ledgers = ledgersByBanker(finalGames, settlements);
      setTotals({ ...moneyTotals(ledgers), hosts: ledgers.every((l) => l.ledger.size === 0 || l.banker === hostHere()) });
      setChecked(true);
    };

    // Couldn't check: show nothing rather than "everyone still owes you".
    refresh(user?.email).catch((err) => {
      console.error("[admin-ledger] load failed", err);
      if (!cancelled) setTotals(null);
    });

    return () => {
      cancelled = true;
    };
  }, [games, user?.email, setTotals]);

  if (!totals) return null;
  const { inPence, outPence, inCount, outCount, people, hosts } = totals;
  if (inPence === 0 && outPence === 0) return null;
  const hidden = checked ? "" : "invisible";

  return (
    <Link
      href={inPence > 0 ? "/admin/owed" : "/admin/payouts"}
      className="block rounded-2xl border border-cyan-400/30 bg-cyan-400/5 hover:border-cyan-400/60 hover:bg-cyan-400/10 backdrop-blur-xl p-4 mb-3 transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400/60"
    >
      <div className="flex items-center justify-between gap-3 flex-wrap">
        <div className="flex items-center gap-3 min-w-0">
          <div className="p-2 rounded-lg bg-cyan-400/10 border border-cyan-400/30 shrink-0">
            <Wallet size={18} className="text-cyan-400" />
          </div>
          <div className="min-w-0">
            <p className="text-lg font-black leading-tight tracking-tight">Still to settle</p>
            <p className={`text-sm text-white/60 ${hidden}`}>
              {people} player{people === 1 ? "" : "s"} to square up with
            </p>
          </div>
        </div>

        <div className={`flex items-center gap-3 sm:gap-6 flex-wrap ${hidden}`}>
          {inPence > 0 && (
            <div className="flex items-center gap-1.5">
              <ArrowDownLeft size={14} className="text-[#7DFF62]" />
              <div>
                <p className="text-sm font-bold text-white/70">
                  {hosts ? "They owe you" : "To come in"}
                </p>
                <p className="text-base md:text-lg font-black text-[#7DFF62] tabular-nums">
                  {formatPence(inPence)}
                  <span className="text-white/60 font-medium text-xs ml-1.5">
                    · {inCount}
                  </span>
                </p>
              </div>
            </div>
          )}
          {outPence > 0 && (
            <div className="flex items-center gap-1.5">
              <ArrowUpRight size={14} className="text-red-400" />
              <div>
                <p className="text-sm font-bold text-white/70">
                  {hosts ? "You owe" : "To pay out"}
                </p>
                <p className="text-base md:text-lg font-black text-red-400 tabular-nums">
                  {formatPence(outPence)}
                  <span className="text-white/60 font-medium text-xs ml-1.5">
                    · {outCount}
                  </span>
                </p>
              </div>
            </div>
          )}
        </div>
      </div>
    </Link>
  );
}
