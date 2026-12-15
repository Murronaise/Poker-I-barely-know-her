import Link from "next/link";
import { formatMoney } from "@/lib/money";
import type { HistoricalGame } from "@/lib/historical-games";
import { isWin, isLoss } from "@/lib/win-rule";
import type { PlayerLifetimeStats } from "./lifetime-stats";

type Props = {
  playerName: string | null;
  games: HistoricalGame[]; // most recent first
  stats: PlayerLifetimeStats[];
};

/** Signed-in player's lifetime net, last result and recent form. Renders
 *  nothing unless the account is linked to a player with sessions. */
export default function MyStatsStrip({ playerName, games, stats }: Props) {
  if (!playerName) return null;
  const lower = playerName.toLowerCase();
  const me = stats.find((s) => s.name.toLowerCase() === lower);
  if (!me) return null;

  const results: { id: string; net: number }[] = [];
  for (const g of games) {
    const p = g.players.find((x) => x.name.toLowerCase() === lower);
    if (p) results.push({ id: g.id, net: p.cashOut - p.buyIn });
    if (results.length >= 5) break;
  }
  const last = results[0];
  const tone = (n: number) => (n >= 0 ? "text-[#39FF14]" : "text-red-400");

  return (
    <Link
      href={`/profile/${encodeURIComponent(lower.replace(/ /g, "-"))}`}
      aria-label={`Your stats: lifetime ${formatMoney(me.netLifetime, { signed: true })}. Open your profile.`}
      className="grid grid-cols-3 gap-2 md:gap-3 bg-white/5 backdrop-blur-xl border border-white/10 hover:border-[#39FF14]/40 rounded-2xl p-3 transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-[#39FF14]/60"
    >
      <div className="min-w-0">
        <p className="text-xs font-bold tracking-wider uppercase text-white/40 truncate">Your net</p>
        <p className={`text-base md:text-lg font-black tabular-nums truncate ${tone(me.netLifetime)}`}>
          {formatMoney(me.netLifetime, { signed: true })}
        </p>
      </div>
      <div className="min-w-0">
        <p className="text-xs font-bold tracking-wider uppercase text-white/40 truncate">Last result</p>
        <p className={`text-base md:text-lg font-black tabular-nums truncate ${last ? tone(last.net) : "text-white/40"}`}>
          {last ? formatMoney(last.net, { signed: true }) : "—"}
        </p>
      </div>
      <div className="min-w-0">
        <p className="text-xs font-bold tracking-wider uppercase text-white/40 truncate">Form</p>
        <div className="flex items-center gap-1 h-6 md:h-7" aria-label={`Last ${results.length} sessions`}>
          {results.length === 0 && <span className="text-white/40">—</span>}
          {[...results].reverse().map((r) => (
            <span
              key={r.id}
              title={formatMoney(r.net, { signed: true })}
              className={`w-2.5 h-2.5 md:w-3 md:h-3 rounded-full ${isWin(r.net) ? "bg-[#39FF14]" : isLoss(r.net) ? "bg-red-400" : "bg-white/30"}`}
            />
          ))}
        </div>
      </div>
    </Link>
  );
}
