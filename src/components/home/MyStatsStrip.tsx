import Link from "next/link";
import type { CSSProperties } from "react";
import { ArrowRight, UserRound } from "lucide-react";
import Sparkline from "@/components/Sparkline";
import { formatMoney } from "@/lib/money";
import { ordinal } from "@/lib/format";
import type { HistoricalGame } from "@/lib/historical-games";
import { isWin, isLoss } from "@/lib/win-rule";
import type { PlayerLifetimeStats } from "./lifetime-stats";

type Props = {
  playerName: string | null;
  games: HistoricalGame[]; // most recent first
  stats: PlayerLifetimeStats[];
};

const FORM_LEN = 5;
const GREEN = "57,255,20";
const RED = "248,113,113";

/** One night in the form row, drawn as a tiny poker chip: dashed edge spots
 *  round a solid inlay, W/L in the middle. Empty sockets pad a short history. */
function FormChip({ net, latest }: { net: number | null; latest: boolean }) {
  if (net === null) {
    return <span aria-hidden className="w-[26px] h-[26px] rounded-full border border-dashed border-white/15 shrink-0" />;
  }
  const rgb = isWin(net) ? GREEN : isLoss(net) ? RED : "255,255,255";
  const letter = isWin(net) ? "W" : isLoss(net) ? "L" : "–";
  return (
    <span
      title={formatMoney(net, { signed: true })}
      className={`relative w-[26px] h-[26px] rounded-full shrink-0 flex items-center justify-center ${latest ? "scale-110" : ""}`}
      style={{
        background: `radial-gradient(circle, rgba(${rgb},0.28) 0 52%, rgba(${rgb},0.85) 53% 100%)`,
        boxShadow: latest ? `0 0 10px rgba(${rgb},0.7)` : `0 0 4px rgba(${rgb},0.25)`,
      }}
    >
      {/* Edge spots, like the stripes on a real chip */}
      <span aria-hidden className="absolute inset-[1.5px] rounded-full border-2 border-dashed border-[#0E1117]/70" />
      <span className="relative text-xs font-black leading-none text-white">{letter}</span>
    </span>
  );
}

const pence = (pounds: number) => Math.round(pounds * 100);

/** "2nd of 9 · £15.61 behind Toby": where they stand all time, and who's next to catch (or who's chasing). */
function standing(me: PlayerLifetimeStats, everyone: PlayerLifetimeStats[]): string | null {
  const others = everyone.filter((s) => s !== me);
  if (!others.length) return null;
  const gap = (s: PlayerLifetimeStats) => pence(s.netLifetime) - pence(me.netLifetime);
  const ahead = others.filter((s) => gap(s) > 0);
  const place = `${ordinal(ahead.length + 1)} of ${everyone.length}`;
  const level = others.find((s) => gap(s) === 0);
  if (level) return `${place} · level with ${level.name}`;
  const next = (ahead.length ? ahead : others).reduce((a, b) => (Math.abs(gap(b)) < Math.abs(gap(a)) ? b : a));
  return `${place} · ${formatMoney(Math.abs(gap(next)) / 100)} ${ahead.length ? "behind" : "clear of"} ${next.name}`;
}

/** Signed-in player's own stat card: lifetime net with a running-net
 *  sparkline, last result, win rate and a five-chip form row. Renders
 *  nothing unless the account is linked to a player with sessions. */
export default function MyStatsStrip({ playerName, games, stats }: Props) {
  if (!playerName) return null;
  const lower = playerName.toLowerCase();
  const me = stats.find((s) => s.name.toLowerCase() === lower);
  if (!me) return null;

  const results: { id: string; net: number; date: string }[] = [];
  for (const g of games) {
    const p = g.players.find((x) => x.name.toLowerCase() === lower);
    if (p) results.push({ id: g.id, net: p.cashOut - p.buyIn, date: g.date });
    if (results.length >= FORM_LEN) break;
  }
  const last = results[0];
  const place = standing(me, stats);
  const up = me.netLifetime >= 0;
  const rgb = up ? GREEN : RED;
  const tone = (n: number) => (n >= 0 ? "text-[#39FF14]" : "text-red-400");
  const wins = results.filter((r) => isWin(r.net)).length;

  // Oldest → newest, left to right, padded with empty sockets on the left.
  const chips: ({ id: string; net: number } | null)[] = [
    ...Array<null>(FORM_LEN - results.length).fill(null),
    ...[...results].reverse(),
  ];

  const ariaParts = [
    `Your stats: lifetime ${formatMoney(me.netLifetime, { signed: true })} over ${me.sessions} night${me.sessions === 1 ? "" : "s"}`,
    place,
    last ? `last result ${formatMoney(last.net, { signed: true })}` : null,
    results.length ? `won ${wins} of last ${results.length}` : null,
  ].filter(Boolean);

  return (
    <Link
      href={`/profile/${encodeURIComponent(lower.replace(/ /g, "-"))}`}
      aria-label={`${ariaParts.join(", ")}. Open your profile.`}
      className="group relative block overflow-hidden rounded-2xl p-4 backdrop-blur-xl border border-[rgba(var(--me-rgb),0.25)] hover:border-[rgba(var(--me-rgb),0.55)] shadow-[0_4px_20px_rgba(0,0,0,0.3),inset_0_1px_0_rgba(255,255,255,0.06)] hover:shadow-[0_0_24px_rgba(var(--me-rgb),0.3),inset_0_1px_0_rgba(255,255,255,0.08)] transition-all duration-300 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#39FF14]/60"
      style={{
        "--me-rgb": rgb,
        background: `radial-gradient(120% 90% at 0% 0%, rgba(${rgb},0.14) 0%, rgba(${rgb},0.04) 45%, transparent 70%), linear-gradient(160deg, rgba(255,255,255,0.07), rgba(255,255,255,0.02))`,
      } as CSSProperties}
    >
      {/* Foil edge along the top, tinted by whether you're up or down */}
      <div
        aria-hidden
        className="absolute top-0 inset-x-0 h-[2px] pointer-events-none"
        style={{ background: `linear-gradient(90deg, transparent, rgba(${rgb},0.9) 30%, rgba(255,255,255,0.8) 50%, rgba(${rgb},0.9) 70%, transparent)` }}
      />

      {/* Header: player badge + sessions/win-rate line */}
      <div className="relative flex items-center gap-2.5">
        <div
          className="p-1.5 rounded-lg shrink-0 border"
          style={{ background: `rgba(${rgb},0.1)`, borderColor: `rgba(${rgb},0.35)` }}
        >
          <UserRound size={14} className={tone(me.netLifetime)} aria-hidden />
        </div>
        <div className="min-w-0">
          <p className="text-sm font-black tracking-widest uppercase truncate">Your game</p>
          <p className="text-xs font-bold tracking-widest uppercase text-white/55 truncate tabular-nums">
            {me.sessions} night{me.sessions === 1 ? "" : "s"} · {me.winRate}% won
          </p>
        </div>
        <ArrowRight
          size={14}
          aria-hidden
          className="ml-auto text-white/55 shrink-0 transition-transform group-hover:translate-x-0.5"
        />
      </div>

      {/* Hero: lifetime net with the running-net line beside it */}
      <div className="relative mt-3 flex items-end gap-3">
        <div className="min-w-0">
          <p className="text-xs font-bold uppercase tracking-[0.2em] text-white/55">Lifetime</p>
          <p
            className={`-mx-4 -mb-4 -mt-3 truncate p-4 text-3xl md:text-4xl font-black tabular-nums leading-none ${tone(me.netLifetime)}`}
            style={{ textShadow: `0 0 18px rgba(${rgb},0.45)` }}
          >
            {formatMoney(me.netLifetime, { signed: true })}
          </p>
        </div>
        <div className="ml-auto shrink-0 pb-0.5">
          <Sparkline data={me.netTrend} positive={up} width={104} height={36} />
        </div>
      </div>
      {place && <p className="relative mt-2 text-sm font-semibold text-white/75 tabular-nums">{place}</p>}

      {/* Perforated divider, then last result + form chips */}
      <div aria-hidden className="relative my-3 border-t border-dashed border-white/10" />
      <div className="relative flex items-center gap-3">
        <div className="min-w-0">
          <p className="text-xs font-bold uppercase tracking-[0.12em] text-white/55">
            {/* "Last · 4 Dec" */}
            Last{last ? ` · ${last.date.replace(/^(\d+ \w{3}).*/, "$1")}` : ""}
          </p>
          <p className={`text-base font-black tabular-nums leading-tight truncate ${last ? tone(last.net) : "text-white/55"}`}>
            {last ? formatMoney(last.net, { signed: true }) : "—"}
          </p>
        </div>
        <div className="ml-auto flex flex-col items-end shrink-0">
          <p className="text-xs font-bold uppercase tracking-[0.12em] text-white/55">
            Form{results.length ? ` · ${wins}/${results.length}` : ""}
          </p>
          <div className="flex items-center gap-1.5 mt-1">
            {chips.map((c, i) => (
              <FormChip key={c?.id ?? `empty-${i}`} net={c ? c.net : null} latest={i === FORM_LEN - 1 && !!c} />
            ))}
          </div>
        </div>
      </div>
    </Link>
  );
}
