"use client";

import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { motion } from "framer-motion";
import { toast } from "sonner";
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
      className="group relative overflow-hidden w-full flex items-center gap-3 pl-4 pr-3 py-2.5 rounded-xl border border-cyan-400/15 bg-[linear-gradient(160deg,rgba(22,101,52,0.22),rgba(0,0,0,0.4)_65%)] shadow-[inset_0_1px_0_rgba(255,255,255,0.06),0_3px_0_rgba(0,0,0,0.45)] hover:border-cyan-400/40 hover:shadow-[0_0_16px_rgba(34,211,238,0.2)] active:translate-y-px text-left transition-[border-color,box-shadow,transform] before:absolute before:inset-y-2.5 before:left-0 before:w-[3px] before:rounded-r-full before:bg-cyan-400 before:shadow-[0_0_10px_rgba(34,211,238,0.7)]"
    >
      <PlayerAvatar
        name={row.playerName}
        avatarUrl={avatarUrl}
        size={36}
        className="rounded-full border border-white/10 shrink-0 ring-2 ring-cyan-400/25 ring-offset-2 ring-offset-[#0a140e]"
      />
      <div className="flex-1 min-w-0">
        <p className="text-sm font-bold truncate">{row.playerName}</p>
        <p className="text-xs text-white/60 truncate">
          <span className="font-bold uppercase tracking-widest text-[10px] text-cyan-300/80">
            {row.kind === "final_count" ? "Final count" : "Exchange"}
          </span>{" "}
          · <span className="tabular-nums text-white/70">{summary}</span>
        </p>
      </div>
      <span className="shrink-0 rounded-full border border-white/[0.08] bg-black/45 px-2 py-0.5 text-[11px] font-mono text-white/65 shadow-[inset_0_1px_3px_rgba(0,0,0,0.6)]">
        {ago(row.createdAt)}
      </span>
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
  requests,
  openId = null,
  onOpenIdDone,
  chipSet,
  players,
  onApplyFinalCount,
  onApplyExchange,
}: {
  /** Every pending request for this game (usePendingChipRequests, read once by LiveGameBoard). */
  requests: ChipCountRequestRow[];
  /** Open straight at this request, from End Game's count-up. Leaving it then goes back there.
   *  Read once on mount: give the panel a new `key` to open a different one. */
  openId?: string | null;
  onOpenIdDone?: () => void;
  chipSet: ChipDenom[];
  players: { name: string; avatar_url?: string }[];
  /** Host's independent count matched the claim: set this player's cashOut (ChipCounter's applyChipCounts shape). */
  onApplyFinalCount: (playerName: string, hostCounts: ChipCountMap) => void;
  /** Host's independent count matched both sides: update the chip breakdown + log the "exchange" event. */
  onApplyExchange: (playerName: string, giving: ChipCountMap, receiving: ChipCountMap) => void;
}) {
  const identity = useMyIdentity();
  const [open, setOpen] = useState(openId !== null);
  const [selectedId, setSelectedId] = useState<string | null>(openId);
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
    onOpenIdDone?.();
  };
  /** Finished with one request: back to the list, or to the count-up if it was opened from there. */
  const leaveRequest = () => {
    if (openId !== null) close();
    else setSelectedId(null);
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
      } else {
        toast.error(`Nothing was changed. ${result.error}`);
      }
    } else {
      const resolved: ChipRequestClaim = { giving: hostGiving, receiving: hostReceiving };
      const resolvedTotalPence = stackPence(chipSet, hostGiving);
      const result = await confirmChipCountRequest(client, { id: selected.id, resolved, resolvedTotalPence, resolvedBy });
      if (result.ok) {
        onApplyExchange(selected.playerName, hostGiving, hostReceiving);
        navigator.vibrate?.(10);
      } else {
        toast.error(`Nothing was changed. ${result.error}`);
      }
    }
    setBusy(false);
    leaveRequest();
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
    const result = await rejectChipCountRequest(client, { id: selected.id, resolved, resolvedTotalPence, resolvedBy });
    if (!result.ok) toast.error(`Couldn't decline it. ${result.error}`);
    setBusy(false);
    leaveRequest();
  };

  if (requests.length === 0 && !open) return null;

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="w-full rounded-xl border border-cyan-400/45 bg-[linear-gradient(180deg,rgba(34,211,238,0.18),rgba(34,211,238,0.06))] px-3 min-h-11 py-2 text-sm font-bold flex items-center justify-between gap-2 shrink-0 text-cyan-300 shadow-[inset_0_1px_0_rgba(255,255,255,0.1),0_3px_0_rgba(0,0,0,0.5)] hover:border-cyan-400/70 hover:shadow-[0_0_20px_rgba(34,211,238,0.3)] active:translate-y-px transition-[border-color,box-shadow,transform]"
      >
        <span className="flex items-center gap-2 uppercase tracking-widest text-xs">
          <span aria-hidden className="relative flex w-2 h-2 shrink-0">
            <span className="absolute inset-0 rounded-full bg-cyan-400 animate-ping opacity-70" />
            <span className="relative w-2 h-2 rounded-full bg-cyan-400 shadow-[0_0_8px_rgba(34,211,238,0.9)]" />
          </span>
          <Coins size={14} />
          {requests.length} chip request{requests.length === 1 ? "" : "s"} waiting
        </span>
        <span className="shrink-0 rounded-full border border-cyan-400/30 bg-black/40 px-2 py-0.5 text-[10px] font-black uppercase tracking-widest shadow-[inset_0_1px_3px_rgba(0,0,0,0.6)]">
          Review
        </span>
      </button>

      {/* On <body>, so it opens above the count-up as well as the table. */}
      {open && createPortal(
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
            className="w-full md:max-w-lg isolate bg-[#0a0d0b] bg-[radial-gradient(ellipse_at_50%_0%,rgba(22,101,52,0.36),rgba(8,30,17,0.45)_50%,rgba(0,0,0,0.6))] border-[5px] border-b-0 md:border-b-[5px] border-[#14100c] rounded-t-[1.75rem] md:rounded-[1.75rem] p-5 pb-[calc(1.25rem+env(safe-area-inset-bottom))] shadow-[inset_0_1px_0_rgba(255,255,255,0.08),0_0_0_1px_rgba(255,255,255,0.06),0_-10px_50px_rgba(0,0,0,0.6)] relative max-h-[90vh] overflow-y-auto"
          >
            {/* Look: the same dark padded rail round a felt face as the
                timer card and roster, so this sheet reads as part of the
                table. Grab handle on phones, where it's a bottom sheet. */}
            <div aria-hidden className="md:hidden mx-auto -mt-2 mb-3 h-1 w-10 rounded-full bg-white/15" />
            <button
              type="button"
              onClick={close}
              aria-label="Close"
              className="absolute top-3 right-3 text-white/60 hover:text-white inline-flex items-center justify-center w-11 h-11 rounded-full hover:bg-black/30 transition-colors"
            >
              <X size={20} />
            </button>

            {!selected ? (
              <>
                <h2 id="chip-requests-title" className="flex items-center gap-2 text-base font-black uppercase tracking-widest pr-10">
                  <span
                    aria-hidden
                    className="inline-block w-3 h-3 rounded-full border-2 border-dashed border-cyan-400/70 bg-cyan-400/20"
                  />
                  Chip requests
                </h2>
                <p className="mt-1 text-xs text-white/60">Tap one to recount their chips yourself.</p>
                <div className="mt-4 flex flex-col gap-2">
                  {requests.length === 0 ? (
                    <p className="rounded-xl border border-dashed border-white/10 bg-black/30 px-3 py-4 text-center text-sm text-white/55">
                      Nothing waiting right now.
                    </p>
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
                  onClick={leaveRequest}
                  className="inline-flex items-center gap-1 min-h-8 px-2.5 -ml-1 mb-3 rounded-lg border border-white/10 bg-black/40 text-xs font-bold text-white/60 hover:text-white hover:border-white/25 uppercase tracking-widest shadow-[inset_0_1px_0_rgba(255,255,255,0.06),0_2px_0_rgba(0,0,0,0.45)] active:translate-y-px transition-colors"
                >
                  <ChevronLeft size={14} /> Back
                </button>
                <div className="flex items-center gap-3 pr-10">
                  <PlayerAvatar
                    name={selected.playerName}
                    avatarUrl={avatarFor(selected.playerName)}
                    size={44}
                    className="rounded-full border border-white/10 shrink-0 ring-2 ring-cyan-400/25 ring-offset-2 ring-offset-[#0a140e]"
                  />
                  <div className="min-w-0">
                    <h2 id="chip-requests-title" className="text-base font-black truncate">
                      {selected.playerName}
                    </h2>
                    <p className="text-xs text-cyan-300/80 uppercase tracking-widest font-bold flex items-center gap-1">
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

                <div className="mt-3 rounded-xl bg-black/50 border border-white/[0.08] shadow-[inset_0_2px_6px_rgba(0,0,0,0.65)] p-3 text-sm text-white/70">
                  <p className="text-[10px] font-bold uppercase tracking-widest text-white/55 mb-1">Their claim</p>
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

                <p className="mt-4 pt-3 border-t border-dashed border-white/10 text-xs text-white/60">
                  <span className="font-bold uppercase tracking-widest text-white/70">Your count</span> — count the same
                  chips they handed over, independently.
                </p>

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
                        <p className="inline-flex items-center gap-1.5 text-xs font-bold tracking-widest uppercase text-white/65">
                          <span
                            aria-hidden
                            className={`inline-block w-2 h-2 rounded-full ${
                              side.label === "Giving" ? "bg-amber-300/80" : "bg-cyan-400/80"
                            }`}
                          />
                          {side.label}
                        </p>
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
                    role="status"
                    className={`mt-3 rounded-xl border-2 p-2.5 flex items-center justify-center gap-2 text-xs font-black uppercase tracking-widest shadow-[inset_0_2px_6px_rgba(0,0,0,0.5)] ${
                      matches
                        ? "border-[#39FF14]/45 bg-[#39FF14]/10 text-[#39FF14] drop-shadow-[0_0_10px_rgba(57,255,20,0.25)]"
                        : "border-red-500/55 bg-red-500/10 text-red-400"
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
                    className={`w-full min-h-12 rounded-xl border-2 font-black text-xs uppercase tracking-widest transition-all ${
                      matches && !busy
                        ? "border-[#39FF14]/50 bg-[linear-gradient(180deg,rgba(57,255,20,0.18),rgba(57,255,20,0.06))] text-[#39FF14] shadow-[inset_0_1px_0_rgba(255,255,255,0.1),0_4px_0_rgba(0,0,0,0.5)] hover:bg-[#39FF14]/20 hover:shadow-[0_0_20px_rgba(57,255,20,0.3)] active:translate-y-px"
                        : "border-white/10 bg-black/40 text-white/50 shadow-[inset_0_2px_5px_rgba(0,0,0,0.6)] pointer-events-none"
                    }`}
                  >
                    Confirm
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void decline()}
                    className="w-full min-h-11 rounded-xl bg-red-500/10 border border-red-500/40 text-xs font-bold text-red-400 uppercase tracking-widest shadow-[inset_0_1px_0_rgba(255,255,255,0.06),0_3px_0_rgba(0,0,0,0.5)] hover:bg-red-500/20 hover:border-red-500/60 active:translate-y-px transition-[background-color,border-color,transform] disabled:opacity-40 disabled:pointer-events-none"
                  >
                    Decline — ask them to recount
                  </button>
                </div>
              </>
            )}
          </motion.div>
        </motion.div>,
        document.body,
      )}
    </>
  );
}

function omit(map: ChipCountMap, id: string): ChipCountMap {
  const next = { ...map };
  delete next[id];
  return next;
}
