"use client";

import { useEffect, useState } from "react";
import { motion } from "framer-motion";
import { AlertTriangle, CheckCircle2, ChevronLeft, Coins, Repeat, X } from "lucide-react";
import PlayerAvatar from "@/components/PlayerAvatar";
import { CountInput } from "@/components/host-tools/ChipCounter";
import { stackPence, type ChipDenom } from "@/lib/chip-count";
import {
  claimsMatch,
  describeChipBreakdown,
  type ChipCountMap,
  type ChipRequestClaim,
} from "@/lib/chip-requests";
import {
  confirmChipCountRequest,
  fetchDeclinedCount,
  rejectChipCountRequest,
  usePendingChipRequests,
  type ChipCountRequestRow,
} from "@/lib/chip-requests-db";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";
import { useMyIdentity } from "@/lib/my-identity";
import { formatMoneyPence } from "@/lib/money";

function ago(iso: string): string {
  const s = Math.max(0, Math.round((Date.now() - Date.parse(iso)) / 1000));
  if (s < 60) return "just now";
  const m = Math.round(s / 60);
  return m < 60 ? `${m}m ago` : `${Math.floor(m / 60)}h ${m % 60}m ago`;
}

/** One pending request in the list screen. */
function RequestRow({
  row,
  avatarUrl,
  onSelect,
}: {
  row: ChipCountRequestRow;
  avatarUrl?: string;
  onSelect: () => void;
}) {
  const summary =
    row.kind === "final_count" && "counts" in row.claimed
      ? formatMoneyPence(row.claimedTotalPence)
      : "giving" in row.claimed
        ? `swap for ${formatMoneyPence(row.claimedTotalPence)}`
        : "";
  return (
    <button
      type="button"
      onClick={onSelect}
      className="w-full flex items-center gap-3 px-3 py-2.5 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-left transition-colors"
    >
      <PlayerAvatar name={row.playerName} avatarUrl={avatarUrl} size={36} className="rounded-full border border-white/10 shrink-0" />
      <div className="flex-1 min-w-0">
        <p className="text-sm font-bold truncate">{row.playerName}</p>
        <p className="text-xs text-white/40">
          {row.kind === "final_count" ? "Final count" : "Exchange"} · {summary}
        </p>
      </div>
      <span className="text-xs font-mono text-white/50 shrink-0">{ago(row.createdAt)}</span>
    </button>
  );
}

/**
 * Host-side chip-count requests: a live badge for pending requests on this
 * game, and the review flow — see the claim, independently re-count the
 * same chips, then confirm (apply it) or decline. Mirrors ChipMismatchSheet's
 * red/green mismatch language and ChipCounter's CountInput stepper.
 */
export default function ChipRequestsPanel({
  gameId,
  chipSet,
  players,
  onApplyFinalCount,
  onApplyExchange,
}: {
  gameId: string;
  chipSet: ChipDenom[];
  players: { name: string; avatar_url?: string }[];
  /** Host's independent count matched the claim: set this player's cashOut (ChipCounter's applyChipCounts shape). */
  onApplyFinalCount: (playerName: string, hostCounts: ChipCountMap) => void;
  /** Host's independent count matched both sides: update the chip breakdown + log the "exchange" event. */
  onApplyExchange: (playerName: string, giving: ChipCountMap, receiving: ChipCountMap) => void;
}) {
  const { requests } = usePendingChipRequests(gameId);
  const identity = useMyIdentity();
  const [open, setOpen] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [hostCounts, setHostCounts] = useState<ChipCountMap>({});
  const [hostGiving, setHostGiving] = useState<ChipCountMap>({});
  const [hostReceiving, setHostReceiving] = useState<ChipCountMap>({});
  const [busy, setBusy] = useState(false);

  // A request can leave the pending list from under us (cancelled by the
  // player, or resolved from another tab) — `selected` naturally falls back
  // to null once its id is gone from `requests`, which is what drives the
  // list-vs-review render below, so no effect is needed to "go back".
  const selected = requests.find((r) => r.id === selectedId) ?? null;

  const [declinedCounts, setDeclinedCounts] = useState<Record<string, number>>({});
  useEffect(() => {
    if (!selected) return;
    let cancelled = false;
    void (async () => {
      const client = createSupabaseBrowserClient();
      const n = await fetchDeclinedCount(client, selected.userId);
      if (!cancelled) setDeclinedCounts((m) => ({ ...m, [selected.userId]: n }));
    })();
    return () => {
      cancelled = true;
    };
  }, [selected]);
  const declinedCount = selected ? (declinedCounts[selected.userId] ?? null) : null;

  const selectRequest = (id: string) => {
    setSelectedId(id);
    setHostCounts({});
    setHostGiving({});
    setHostReceiving({});
  };

  const avatarFor = (name: string) => players.find((p) => p.name === name)?.avatar_url;

  const claimedCounts = selected && "counts" in selected.claimed ? selected.claimed.counts : null;
  const claimedGiving = selected && "giving" in selected.claimed ? selected.claimed.giving : null;
  const claimedReceiving = selected && "receiving" in selected.claimed ? selected.claimed.receiving : null;

  const finalMatches = claimedCounts ? claimsMatch(hostCounts, claimedCounts) : false;
  const exchangeMatches =
    claimedGiving && claimedReceiving ? claimsMatch(hostGiving, claimedGiving) && claimsMatch(hostReceiving, claimedReceiving) : false;
  const matches = selected?.kind === "final_count" ? finalMatches : exchangeMatches;
  const hostHasCounted =
    selected?.kind === "final_count"
      ? Object.keys(hostCounts).length > 0
      : Object.keys(hostGiving).length > 0 || Object.keys(hostReceiving).length > 0;

  const close = () => {
    setOpen(false);
    setSelectedId(null);
  };

  const confirm = async () => {
    if (!selected || busy || !matches) return;
    setBusy(true);
    const client = createSupabaseBrowserClient();
    const resolvedBy = identity?.userId;
    if (!resolvedBy) {
      setBusy(false);
      return;
    }
    if (selected.kind === "final_count") {
      const resolved: ChipRequestClaim = { counts: hostCounts };
      const resolvedTotalPence = stackPence(chipSet, hostCounts);
      const result = await confirmChipCountRequest(client, { id: selected.id, resolved, resolvedTotalPence, resolvedBy });
      if (result.ok) {
        onApplyFinalCount(selected.playerName, hostCounts);
        navigator.vibrate?.(10);
      }
    } else {
      const resolved: ChipRequestClaim = { giving: hostGiving, receiving: hostReceiving };
      const resolvedTotalPence = stackPence(chipSet, hostGiving);
      const result = await confirmChipCountRequest(client, { id: selected.id, resolved, resolvedTotalPence, resolvedBy });
      if (result.ok) {
        onApplyExchange(selected.playerName, hostGiving, hostReceiving);
        navigator.vibrate?.(10);
      }
    }
    setBusy(false);
    setSelectedId(null);
  };

  const decline = async () => {
    if (!selected || busy) return;
    setBusy(true);
    const client = createSupabaseBrowserClient();
    const resolvedBy = identity?.userId;
    if (!resolvedBy) {
      setBusy(false);
      return;
    }
    const resolved: ChipRequestClaim =
      selected.kind === "final_count" ? { counts: hostCounts } : { giving: hostGiving, receiving: hostReceiving };
    const resolvedTotalPence =
      selected.kind === "final_count" ? stackPence(chipSet, hostCounts) : stackPence(chipSet, hostGiving);
    await rejectChipCountRequest(client, { id: selected.id, resolved, resolvedTotalPence, resolvedBy });
    setBusy(false);
    setSelectedId(null);
  };

  if (requests.length === 0 && !open) return null;

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="w-full rounded-xl border px-3 py-2 text-sm font-bold flex items-center justify-between gap-2 transition-colors shrink-0 border-cyan-400/40 bg-cyan-400/10 text-cyan-300 hover:bg-cyan-400/20 animate-pulse"
      >
        <span className="flex items-center gap-1.5 uppercase tracking-widest text-xs">
          <Coins size={14} />
          {requests.length} chip request{requests.length === 1 ? "" : "s"} waiting
        </span>
      </button>

      {open && (
        <motion.div
          role="dialog"
          aria-modal="true"
          aria-labelledby="chip-requests-title"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          className="fixed inset-0 z-[100] bg-black/80 backdrop-blur-md flex items-end md:items-center justify-center md:p-6"
          onClick={close}
        >
          <motion.div
            initial={{ y: 40, opacity: 0.8 }}
            animate={{ y: 0, opacity: 1 }}
            transition={{ type: "spring", damping: 28, stiffness: 320 }}
            onClick={(e) => e.stopPropagation()}
            className="w-full md:max-w-lg bg-[#0E1117] border border-white/10 rounded-t-3xl md:rounded-3xl p-5 pb-[calc(1.25rem+env(safe-area-inset-bottom))] shadow-[0_-10px_50px_rgba(0,0,0,0.6)] relative max-h-[90vh] overflow-y-auto"
          >
            <button
              type="button"
              onClick={close}
              aria-label="Close"
              className="absolute top-3 right-3 text-white/50 hover:text-white inline-flex items-center justify-center w-11 h-11 rounded-md hover:bg-white/5 transition-colors"
            >
              <X size={20} />
            </button>

            {!selected ? (
              <>
                <h2 id="chip-requests-title" className="text-base font-black uppercase tracking-widest pr-10">
                  Chip requests
                </h2>
                <div className="mt-4 flex flex-col gap-2">
                  {requests.length === 0 ? (
                    <p className="text-sm text-white/40">Nothing waiting right now.</p>
                  ) : (
                    requests.map((r) => (
                      <RequestRow key={r.id} row={r} avatarUrl={avatarFor(r.playerName)} onSelect={() => selectRequest(r.id)} />
                    ))
                  )}
                </div>
              </>
            ) : (
              <>
                <button
                  type="button"
                  onClick={() => setSelectedId(null)}
                  className="inline-flex items-center gap-1 text-xs font-bold text-white/50 hover:text-white uppercase tracking-widest mb-2"
                >
                  <ChevronLeft size={14} /> Back
                </button>
                <div className="flex items-center gap-3 pr-10">
                  <PlayerAvatar
                    name={selected.playerName}
                    avatarUrl={avatarFor(selected.playerName)}
                    size={40}
                    className="rounded-full border border-white/10 shrink-0"
                  />
                  <div className="min-w-0">
                    <h2 id="chip-requests-title" className="text-base font-black truncate">
                      {selected.playerName}
                    </h2>
                    <p className="text-xs text-white/40 uppercase tracking-widest font-bold flex items-center gap-1">
                      {selected.kind === "exchange" && <Repeat size={11} />}
                      {selected.kind === "final_count" ? "Final count" : "Chip exchange"}
                    </p>
                  </div>
                </div>

                {declinedCount !== null && declinedCount > 0 && (
                  <p className="mt-2 inline-flex items-center gap-1.5 text-xs font-bold text-amber-300 bg-amber-400/10 border border-amber-400/30 rounded-lg px-2.5 py-1.5">
                    <AlertTriangle size={12} /> {declinedCount} past miscount{declinedCount === 1 ? "" : "s"} — count extra carefully
                  </p>
                )}

                <div className="mt-3 rounded-xl bg-white/5 border border-white/10 p-3 text-sm text-white/70">
                  {selected.kind === "final_count" && claimedCounts ? (
                    <>
                      Claims{" "}
                      <span className="font-bold text-white">{describeChipBreakdown(chipSet, claimedCounts)}</span> ={" "}
                      <span className="font-bold text-[#39FF14]">{formatMoneyPence(selected.claimedTotalPence)}</span>
                    </>
                  ) : claimedGiving && claimedReceiving ? (
                    <>
                      Offers <span className="font-bold text-white">{describeChipBreakdown(chipSet, claimedGiving)}</span> for{" "}
                      <span className="font-bold text-white">{describeChipBreakdown(chipSet, claimedReceiving)}</span>
                    </>
                  ) : null}
                </div>

                <p className="mt-3 text-xs text-white/45">Count the same chips they handed over, independently.</p>

                {selected.kind === "final_count" ? (
                  <div className="mt-2 flex flex-wrap gap-2">
                    {chipSet.map((d) => (
                      <CountInput
                        key={d.id}
                        denom={d}
                        value={hostCounts[d.id]}
                        onChange={(n) => setHostCounts((m) => (n === undefined ? omit(m, d.id) : { ...m, [d.id]: n }))}
                      />
                    ))}
                  </div>
                ) : (
                  <div className="mt-2 flex flex-col gap-3">
                    {(
                      [
                        { label: "Giving", map: hostGiving, setMap: setHostGiving },
                        { label: "Receiving", map: hostReceiving, setMap: setHostReceiving },
                      ] as const
                    ).map((side) => (
                      <div key={side.label} className="flex flex-col gap-2">
                        <p className="text-xs font-bold tracking-widest uppercase text-white/50">{side.label}</p>
                        <div className="flex flex-wrap gap-2">
                          {chipSet.map((d) => (
                            <CountInput
                              key={d.id}
                              denom={d}
                              value={side.map[d.id]}
                              onChange={(n) => side.setMap((m) => (n === undefined ? omit(m, d.id) : { ...m, [d.id]: n }))}
                            />
                          ))}
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                {hostHasCounted && (
                  <div
                    className={`mt-3 rounded-xl border p-2.5 flex items-center justify-center gap-2 text-xs font-bold uppercase tracking-widest ${
                      matches
                        ? "border-[#39FF14]/40 bg-[#39FF14]/10 text-[#39FF14]"
                        : "border-red-500/50 bg-red-500/10 text-red-400"
                    }`}
                  >
                    {matches ? (
                      <>
                        <CheckCircle2 size={14} /> Matches their claim
                      </>
                    ) : (
                      <>
                        <AlertTriangle size={14} /> Doesn&apos;t match
                      </>
                    )}
                  </div>
                )}

                <div className="mt-4 flex flex-col gap-2">
                  <button
                    type="button"
                    disabled={!matches || busy}
                    onClick={() => void confirm()}
                    className={`w-full min-h-11 rounded-xl border-2 font-black text-xs uppercase tracking-widest transition-all ${
                      matches && !busy
                        ? "border-[#39FF14]/50 bg-[#39FF14]/10 text-[#39FF14] hover:bg-[#39FF14]/20 hover:shadow-[0_0_20px_rgba(57,255,20,0.3)]"
                        : "border-white/10 bg-white/5 text-white/30 pointer-events-none"
                    }`}
                  >
                    Confirm
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void decline()}
                    className="w-full min-h-11 rounded-xl bg-red-500/10 border border-red-500/40 text-xs font-bold text-red-400 uppercase tracking-widest hover:bg-red-500/20 transition-colors disabled:opacity-40"
                  >
                    Decline — ask them to recount
                  </button>
                </div>
              </>
            )}
          </motion.div>
        </motion.div>
      )}
    </>
  );
}

function omit(map: ChipCountMap, id: string): ChipCountMap {
  const next = { ...map };
  delete next[id];
  return next;
}
