"use client";

import { useMemo, type CSSProperties } from "react";
import { Users } from "lucide-react";
import type { HistoricalGame } from "@/lib/historical-games";
import StatTile from "@/components/StatTile";
import OverlappingCards from "@/components/icons/OverlappingCards";
import PotBucket from "@/components/icons/PotBucket";
import PotBucketFull from "@/components/icons/PotBucketFull";
import { formatCurrency } from "@/lib/format";
import { ConsoleHeader } from "./console-kit";

type Props = {
  games: HistoricalGame[];
  /** Games have been fetched (sessions, volume, biggest pot are real). */
  loaded: boolean;
  /** The Players count has been resolved (seed roster + registered extras). */
  playersLoaded: boolean;
  totalPlayerCount: number;
  /** Delay for the CSS entrance (`rise-in`), in ms. */
  riseDelayMs?: number;
};

export default function HeadlineStats({ games, loaded, playersLoaded, totalPlayerCount, riseDelayMs = 0 }: Props) {
  const totalVolume = useMemo(() => games.reduce((sum, g) => sum + g.totalPot, 0), [games]);
  const biggestGame = useMemo(() => {
    if (games.length === 0) return null;
    return games.reduce(
      (best, g) => (g.totalPot > (best?.totalPot ?? 0) ? g : best),
      games[0],
    );
  }, [games]);

  // Each tile has its own `ready` flag. Until it is true the tile shows a
  // skeleton and a "loading" aria-label, so no 0 / £0.00 / "No sessions"
  // is ever rendered or announced for data that simply hasn't arrived yet.
  // A zero only appears once the data has loaded and is genuinely empty.
  const headlineStats = useMemo(() => {
    const biggest = biggestGame;
    return [
      {
        label: "Sessions",
        caption: "game nights",
        ready: loaded,
        value: String(games.length),
        icon: OverlappingCards,
        hue: "green" as const,
        href: "/games",
        ariaLabel: loaded
          ? `${games.length} sessions tracked. Open games list.`
          : "Sessions loading. Open games list.",
      },
      {
        label: "Total Pot",
        caption: "all time",
        ready: loaded,
        value: formatCurrency(totalVolume),
        icon: PotBucket,
        hue: "cyan" as const,
        href: "/stats",
        ariaLabel: loaded
          ? `Total pot ${formatCurrency(totalVolume)}. Open the breakdown.`
          : "Total pot loading. Open the breakdown.",
      },
      {
        label: "Players",
        caption: "on the roster",
        ready: playersLoaded,
        value: String(totalPlayerCount),
        icon: Users,
        hue: "yellow" as const,
        href: "/players",
        ariaLabel: playersLoaded
          ? `${totalPlayerCount} players. Open roster.`
          : "Players loading. Open roster.",
      },
      {
        label: "Biggest Pot",
        caption: biggest ? biggest.date : "no sessions yet",
        ready: loaded,
        value: biggest ? formatCurrency(biggest.totalPot) : "£0.00",
        icon: PotBucketFull,
        hue: "orange" as const,
        href: biggest ? `/games/history/${biggest.id}` : "/games",
        ariaLabel: !loaded
          ? "Biggest pot loading. Open games list."
          : biggest
            ? `Biggest pot ${formatCurrency(biggest.totalPot)} on ${biggest.date}. Open that session.`
            : "No sessions",
      },
    ];
  }, [games, loaded, playersLoaded, totalVolume, totalPlayerCount, biggestGame]);

  return (
      <div className="px-4 md:px-6 xl:px-12 shrink-0">
        <div className="rise-in" style={{ "--rise-delay": `${riseDelayMs}ms` } as CSSProperties}>
          <ConsoleHeader
            tone="cyan"
            label="Totals"
            right={
              <span className="font-mono text-[10px] font-bold uppercase tracking-[0.22em] text-white/30">
                All time
              </span>
            }
          />
        </div>
        <div className="grid grid-cols-2 md:grid-cols-4 gap-2 md:gap-3">
          {headlineStats.map((s, i) => (
            // Entrance is CSS (`rise-in`, on this wrapper) so it plays before
            // the JS loads; Framer only handles the hover lift inside it (a
            // CSS animation's end state would override Framer's transform if
            // both sat on one element).
            <div
              key={s.label}
              className="rise-in"
              style={{ "--rise-delay": `${riseDelayMs + 80 + i * 60}ms` } as CSSProperties}
            >
            <StatTile
              label={s.label}
              value={s.value}
              caption={s.caption}
              icon={s.icon}
              hue={s.hue}
              href={s.href}
              ariaLabel={s.ariaLabel}
              ready={s.ready}
            />
            </div>
          ))}
        </div>
      </div>
  );
}
