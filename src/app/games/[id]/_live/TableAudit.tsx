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

  return (
    <div className="bg-white/5 backdrop-blur-xl border border-white/10 rounded-2xl p-4 shadow-lg shrink-0">
      <div className="flex items-center justify-between mb-2.5">
        <h3 className="text-white/50 font-bold tracking-widest uppercase text-xs">
          Table Audit
        </h3>
        {showMostIn && mostIn && (
          <span
            title="Still in, with the biggest total buy-in"
            className="flex items-center gap-1 text-xs font-bold tracking-widest uppercase text-white/50"
          >
            <Coins size={10} className="text-yellow-400/80" /> Most in: {mostIn.name}
          </span>
        )}
      </div>

      <div className="space-y-1.5">
        <div className="flex justify-between items-center text-sm">
          <span className="text-white/60">Buy-ins</span>
          <span className="font-bold text-[#39FF14]">{formatMoney(totalBuyIns)}</span>
        </div>
        <div className="flex justify-between items-center text-sm">
          <span className="text-white/60">Cashed Out</span>
          <span className="font-bold text-white">{formatMoney(totalCashOuts)}</span>
        </div>
        <div className="pt-2 border-t border-white/10 flex justify-between items-center">
          <span className="text-xs font-bold uppercase tracking-wider text-white/50">
            Chips on Table
          </span>
          <span className="font-black text-lg text-cyan-400 tabular-nums">
            {formatMoney(totalBuyIns - totalCashOuts)}
          </span>
        </div>
        <div className="flex justify-between items-center text-xs tracking-widest uppercase font-bold text-white/30">
          <span>Still In</span>
          <span>{stillIn.length} / {players.length}</span>
        </div>
        <div className="flex justify-between items-center text-xs tracking-widest uppercase font-bold text-white/30 pt-1">
          <span>Session</span>
          <span className="font-mono">{formatSessionTime(sessionSeconds)}</span>
        </div>
      </div>
    </div>
  );
}
