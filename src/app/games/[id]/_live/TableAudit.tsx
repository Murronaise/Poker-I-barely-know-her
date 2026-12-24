import { Coins } from "lucide-react";
import { formatSessionTime, type PlayerState } from "./types";
import { formatMoney } from "@/lib/money";

/** Left-column money check: buy-ins vs cash-outs, chips left, who's in. */
export default function TableAudit({
  players,
  sessionSeconds,
}: {
  players: PlayerState[];
  sessionSeconds: number;
}) {
  const totalBuyIns = players.reduce((sum, p) => sum + p.buyIn, 0);
  const totalCashOuts = players.reduce((sum, p) => sum + (p.cashOut || 0), 0);
  const stillIn = players.filter((p) => p.cashOut === null);
  // Stacks aren't tracked during a cash game, so the only honest "leader"
  // is whoever has put the most money in (it used to wear a crown, which
  // usually crowned the night's biggest loser).
  const mostIn =
    stillIn.length > 0
      ? stillIn.reduce((best, p) => (p.buyIn > best.buyIn ? p : best), stillIn[0])
      : null;
  const showMostIn = !!mostIn && stillIn.some((p) => p.buyIn < mostIn.buyIn);

  // Look: the bank's corner of the table — the same dark padded rail around
  // a felt face as the timer card above it, with each total read out of a
  // sunk chip-tray well and "chips on table" as the big cyan pot.
  const well =
    "rounded-lg border border-white/[0.07] bg-black/45 shadow-[inset_0_2px_5px_rgba(0,0,0,0.6)]";
  const stillInPct = players.length > 0 ? (stillIn.length / players.length) * 100 : 0;

  return (
    <div className="relative isolate overflow-hidden rounded-[1.5rem] border-[5px] table-rail table-cloth p-4 shrink-0">
      {/* Stitched seam just inside the rail */}
      <div
        aria-hidden
        className="absolute inset-1.5 rounded-[1.05rem] border border-dashed border-white/[0.07] pointer-events-none -z-10"
      />
      <div className="flex items-center justify-between gap-2 mb-3">
        <h3 className="inline-flex items-center gap-1.5 rounded-full border border-white/10 bg-[#050709]/60 px-2.5 py-0.5 text-white/85 font-bold tracking-widest uppercase text-xs shadow-[inset_0_1px_3px_rgba(0,0,0,0.6)]">
          <Coins size={11} className="text-cyan-400/80" />
          Table Audit
        </h3>
        {showMostIn && mostIn && (
          <span
            title="Still in, with the biggest total buy-in"
            className="min-w-0 flex items-center gap-1 text-xs font-bold tracking-wider uppercase text-white/85"
          >
            <span
              aria-hidden
              className="inline-block w-2.5 h-2.5 shrink-0 rounded-full border border-dashed border-yellow-400/70 bg-yellow-400/20"
            />
            <span className="truncate">Most in: <span className="text-white/75">{mostIn.name}</span></span>
          </span>
        )}
      </div>

      <div className="grid grid-cols-2 gap-2">
        <div className={`${well} px-2.5 py-1.5 flex flex-col leading-none`}>
          <span className="text-xs font-bold uppercase tracking-wide text-white/55 mb-1">Buy-ins</span>
          <span className="text-sm font-black tabular-nums text-[#39FF14] truncate">{formatMoney(totalBuyIns)}</span>
        </div>
        <div className={`${well} px-2.5 py-1.5 flex flex-col leading-none`}>
          <span className="text-xs font-bold uppercase tracking-wide text-white/55 mb-1">Cashed Out</span>
          <span className="text-sm font-black tabular-nums text-white/90 truncate">{formatMoney(totalCashOuts)}</span>
        </div>
      </div>

      <div className={`${well} mt-2 px-3 py-2 flex justify-between items-center`}>
        <span className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-white/65">
          <span
            aria-hidden
            className="inline-block w-3 h-3 rounded-full border-2 border-dashed border-cyan-400/70 bg-cyan-400/20"
          />
          Chips on Table
        </span>
        <span className="font-black text-lg text-cyan-400 tabular-nums drop-shadow-[0_0_10px_rgba(34,211,238,0.45)]">
          {formatMoney(totalBuyIns - totalCashOuts)}
        </span>
      </div>

      <div className="mt-3 pt-2.5 border-t border-dashed border-white/10 space-y-1.5">
        <div className="flex justify-between items-center text-xs tracking-widest uppercase font-bold text-white/85">
          <span>Still In</span>
          <span className="tabular-nums">
            <span className="text-[#39FF14]/90">{stillIn.length}</span> / {players.length}
          </span>
        </div>
        <div
          aria-hidden
          className="h-1.5 rounded-full bg-black/50 shadow-[inset_0_1px_2px_rgba(0,0,0,0.7)] overflow-hidden"
        >
          <div
            className="h-full rounded-full bg-[#39FF14]/70 shadow-[0_0_8px_rgba(57,255,20,0.5)] transition-[width] duration-500"
            style={{ width: `${stillInPct}%` }}
          />
        </div>
        {stillIn.length > 0 && (
          <div className="flex justify-between items-center text-xs tracking-widest uppercase font-bold text-white/85 pt-1">
            <span>Average stack</span>
            <span className="tabular-nums text-cyan-300">{formatMoney((totalBuyIns - totalCashOuts) / stillIn.length)}</span>
          </div>
        )}
        <div className="flex justify-between items-center text-xs tracking-widest uppercase font-bold text-white/85 pt-1">
          <span>Night so far</span>
          <span className="font-mono text-white/70">{formatSessionTime(sessionSeconds)}</span>
        </div>
      </div>
    </div>
  );
}
