"use client";

import { symbolHere } from "@/lib/groups/settings";
import { useMemo, type CSSProperties } from "react";
import type { HistoricalGame } from "@/lib/historical-games";
import StatTile from "@/components/StatTile";
import { formatCurrency } from "@/lib/format";
import { everyNight, firstYear } from "@/lib/session-habits";
import { ConsoleHeader } from "./console-kit";

type Props = {
  games: HistoricalGame[];
  /** Points nights, as "2026-12-05". They count as nights, but have no pot. */
  pointsDates: string[];
  /** Games have been fetched (nights, total and biggest pot are real). */
  loaded: boolean;
  /** The Players count has been resolved (seed roster + registered extras). */
  playersLoaded: boolean;
  totalPlayerCount: number;
  /** Delay for the CSS entrance (`rise-in`), in ms. */
  riseDelayMs?: number;
};

export default function HeadlineStats({ games, pointsDates, loaded, playersLoaded, totalPlayerCount, riseDelayMs = 0 }: Props) {
  const totalVolume = useMemo(() => games.reduce((sum, g) => sum + g.totalPot, 0), [games]);
  const biggestGame = useMemo(() => {
    if (games.length === 0) return null;
    return games.reduce(
      (best, g) => (g.totalPot > (best?.totalPot ?? 0) ? g : best),
      games[0],
    );
  }, [games]);

  // Each tile has its own `ready` flag. Until it is true the tile shows a
  // skeleton and a "loading" aria-label, so no 0 / £0.00 / "none yet"
  // is ever rendered or announced for data that simply hasn't arrived yet.
  // A zero only appears once the data has loaded and is genuinely empty.
  const headlineStats = useMemo(() => {
    const biggest = biggestGame;
    const nights = everyNight(games, pointsDates);
    const since = firstYear(nights);
    return [
      {
        label: "Game nights",
        caption: since ? `since ${since}` : "none yet",
        ready: loaded,
        value: String(nights.length),
        picture: "lamp" as const,
        hue: "blue" as const,
        href: "/games",
        ariaLabel: loaded
          ? `${nights.length} game nights${since ? ` since ${since}` : ""}. Open the list.`
          : "Game nights loading. Open the list.",
      },
      {
        label: "Total pot",
        caption: games.length > 0 ? `${formatCurrency(totalVolume / games.length)} a night` : "none yet",
        ready: loaded,
        value: formatCurrency(totalVolume),
        picture: "safe" as const,
        hue: "cyan" as const,
        href: "/stats",
        ariaLabel: loaded
          ? `Total pot ${formatCurrency(totalVolume)}. Open the breakdown.`
          : "Total pot loading. Open the breakdown.",
      },
      {
        label: "Players",
        caption: "on the books",
        ready: playersLoaded,
        value: String(totalPlayerCount),
        picture: "shades" as const,
        hue: "violet" as const,
        href: "/players",
        ariaLabel: playersLoaded
          ? `${totalPlayerCount} players. Open roster.`
          : "Players loading. Open Players.",
      },
      {
        label: "Biggest pot",
        caption: biggest ? biggest.date : "none yet",
        ready: loaded,
        value: biggest ? formatCurrency(biggest.totalPot) : `${symbolHere()}0.00`,
        picture: "summit" as const,
        hue: "orange" as const,
        href: biggest ? `/games/history/${biggest.id}` : "/games",
        ariaLabel: !loaded
          ? "Biggest pot loading. Open the list."
          : biggest
            ? `Biggest pot ${formatCurrency(biggest.totalPot)} on ${biggest.date}. Open that night.`
            : "No nights yet",
      },
    ];
  }, [games, pointsDates, loaded, playersLoaded, totalVolume, totalPlayerCount, biggestGame]);

  return (
      <div className="px-4 md:px-6 xl:px-12 shrink-0">
        <div className="rise-in" style={{ "--rise-delay": `${riseDelayMs}ms` } as CSSProperties}>
          <ConsoleHeader
            tone="cyan"
            label="Totals"
            right={
              <span className="text-sm font-bold text-white/70">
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
              below
              caption={s.caption}
              picture={s.picture}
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
