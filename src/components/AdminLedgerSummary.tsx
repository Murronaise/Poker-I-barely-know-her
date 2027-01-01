"use client";

// Admin-only summary tile: total outstanding balances across every player,
// split into "they owe you" and "you owe them" so a glance gives the
// money-flow direction without doing maths. Renders nothing for
// non-admins (we still call the ledger fetch, but the result map is empty
// after RLS filtering, so the totals are zero and we suppress).

import { useEffect, useState } from "react";
import Row from "@/components/vault/Row";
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
  const { inPence, outPence, inCount, outCount, hosts } = totals;
  if (inPence === 0 && outPence === 0) return null;
  const hidden = checked ? "" : "invisible";

  const all = formatPence(inPence + outPence);
  const people_ = (n: number) => `${n} ${n === 1 ? "person" : "people"}`;
  return (
    <div className={hidden}>
      <Row
        icon="money"
        title={`${all} still to be paid`}
        detail={
          <>
            {inPence > 0 && <span className="block">{`${formatPence(inPence)} to come in from ${people_(inCount)}`}</span>}
            {outPence > 0 && <span className="block">{`${formatPence(outPence)} to go out to ${people_(outCount)}`}</span>}
            {!hosts && <span className="block">Some of it is held by somebody else</span>}
          </>
        }
        end="Settle up"
        tone="wait"
        href={inPence > 0 ? "/admin/owed" : "/admin/payouts"}
      />
    </div>
  );
}
