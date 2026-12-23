"use client";

// The badge cabinet on a player's page. What they've earned stands lit on a
// shelf; the rest is grey, with how close they are. Tapping one opens it large.
// Worked out from the games list, with no Supabase calls.

import { useMemo, useState, type CSSProperties } from "react";
import { AnimatePresence } from "framer-motion";
import { Award } from "lucide-react";
import BadgePopup from "@/components/BadgePopup";
import { OnShelf, Shelves } from "@/components/Shelf";
import {
  achievementHolders,
  cabinetOrder,
  evaluatePlayerAchievements,
  whoElseHasIt,
  type EvaluatedAchievement,
} from "@/lib/achievements";
import type { HistoricalGame } from "@/lib/historical-games";

export default function AchievementsGrid({
  playerName,
  games,
  now,
  avatarMap,
}: {
  playerName: string;
  games: HistoricalGame[];
  now: Date;
  avatarMap: Record<string, string>;
}) {
  const badges = useMemo(
    () => cabinetOrder(evaluatePlayerAchievements(playerName, games, now)),
    [playerName, games, now],
  );
  const earned = badges.filter((b) => b.unlocked).length;
  const [open, setOpen] = useState<EvaluatedAchievement | null>(null);
  const others = open
    ? achievementHolders(open.id, games).filter((name) => name.toLowerCase() !== playerName.toLowerCase())
    : [];

  // Wider screens have room for every badge. A phone starts with what's been
  // earned and at least the three closest, in full rows of three.
  const [showAll, setShowAll] = useState(false);
  const folded = Math.ceil((earned + 3) / 3) * 3;

  return (
    <section className="bg-white/5 backdrop-blur-xl border border-white/10 rounded-2xl p-4 md:p-5 mb-4">
      <div className="flex items-center gap-2 mb-2">
        <div className="p-1.5 rounded-lg bg-yellow-400/10 border border-yellow-400/30 shrink-0">
          <Award size={14} className="text-yellow-400" />
        </div>
        <h2 className="text-sm md:text-base font-black tracking-widest uppercase">Achievements</h2>
        <span className="text-xs font-bold tracking-widest uppercase text-white/60 ml-1 tabular-nums">
          {earned} / {badges.length}
        </span>
      </div>
      <p className="mb-4 text-[13px] text-white/65">Tap one to see how to earn it.</p>

      <Shelves>
        {badges.map((b, i) => (
          <li
            key={b.id}
            className={`rise-in ${i < folded || showAll ? "" : "max-sm:hidden"}`}
            style={{ "--rise-delay": `${(i < folded ? i : i - folded) * 40}ms` } as CSSProperties}
          >
            <button
              type="button"
              onClick={() => setOpen(b)}
              className="block w-full rounded-xl transition-transform active:scale-95 focus:outline-none focus-visible:ring-2 focus-visible:ring-white/60"
            >
              <OnShelf
                picture={b.picture}
                colour={b.colour}
                name={b.name}
                line={b.unlocked ? (b.unlockedAt ?? "Earned") : (b.soFar ?? "Not yet")}
                progress={b.unlocked ? undefined : b.progress}
              />
            </button>
          </li>
        ))}
      </Shelves>

      {folded < badges.length && (
        <button
          type="button"
          onClick={() => setShowAll((v) => !v)}
          aria-expanded={showAll}
          className="sm:hidden mt-4 w-full min-h-11 rounded-xl border border-white/10 bg-black/20 text-xs font-black tracking-widest uppercase text-white/60 hover:text-[#39FF14] transition-colors"
        >
          {showAll ? "Show fewer" : `Show all ${badges.length}`}
        </button>
      )}

      <AnimatePresence>
        {open && (
          <BadgePopup
            badge={open}
            status={open.unlocked ? `Earned ${open.unlockedAt ?? ""}`.trim() : (open.soFar ?? "Not yet")}
            others={{ names: others, line: whoElseHasIt(others, open.unlocked) }}
            avatarMap={avatarMap}
            onClose={() => setOpen(null)}
          />
        )}
      </AnimatePresence>
    </section>
  );
}
