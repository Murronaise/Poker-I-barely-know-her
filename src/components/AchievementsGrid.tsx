"use client";

// The trophy cabinet on a player's page. What they've won stands lit on the shelves; the rest is listed
// under it, with how close they are. Tapping one opens it large.
// Worked out from the games list, with no Supabase calls.

import { useMemo, useState } from "react";
import { AnimatePresence } from "framer-motion";
import BadgePopup from "@/components/BadgePopup";
import { ROW } from "@/components/vault/Row";
import { WORDS } from "@/components/vault/kit";
import { inList, trophyPicture } from "@/components/vault/trophies";
import {
  achievementHolders,
  cabinetOrder,
  evaluatePlayerAchievements,
  whoElseHasIt,
  type EvaluatedAchievement,
} from "@/lib/achievements";
import type { HistoricalGame } from "@/lib/historical-games";
import css from "./cabinet.module.css";

/** How many still to win show before "Show all". */
const CLOSEST = 3;
/** Where the middle of each stand is, out of 156. */
const MIDDLES = [79, 78, 77];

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
  const won = badges.filter((b) => b.unlocked);
  const left = badges.filter((b) => !b.unlocked);
  const rows = Array.from({ length: Math.ceil(won.length / 3) }, (_, r) => won.slice(r * 3, r * 3 + 3));
  const [open, setOpen] = useState<EvaluatedAchievement | null>(null);
  const others = open
    ? achievementHolders(open.id, games).filter((name) => name.toLowerCase() !== playerName.toLowerCase())
    : [];
  const [showAll, setShowAll] = useState(false);

  return (
    <section aria-label="Trophies">
      <div className="flex min-h-11 items-center justify-between gap-3 px-5">
        <h2 className="text-[19px] font-bold leading-tight">Trophies</h2>
        <span className="text-[15px] font-semibold text-[#C9C4B8]">
          {won.length} of {badges.length}
        </span>
      </div>

      {rows.length > 0 && (
        <div className={css.box}>
          {rows.map((row, r) => (
            <div key={r} className={css.row}>
              {row.map((b, i) => (
                <button key={b.id} type="button" className={css.cell} style={{ left: `${(i * 117 * 100) / 390}%` }} onClick={() => setOpen(b)}>
                  {/* eslint-disable-next-line @next/next/no-img-element -- drawn to its own size */}
                  <img src={`/vault/trophies/${"abc"[i]}-${b.picture}.webp`} alt="" loading="lazy" />
                  <span style={{ left: `${(MIDDLES[i] * 100) / 156}%` }}>
                    {b.name}
                    <small>{b.unlockedAt ?? "Won"}</small>
                  </span>
                </button>
              ))}
            </div>
          ))}
        </div>
      )}

      <div className="px-5">
        <h3 className="mt-5 text-[17px] font-bold">{left.length ? "Still to win" : "All of them won"}</h3>
        <ul>
          {left.slice(0, showAll ? undefined : CLOSEST).map((b) => (
            <li key={b.id}>
              <button type="button" onClick={() => setOpen(b)} className={ROW}>
                {/* eslint-disable-next-line @next/next/no-img-element -- a small fixed file */}
                <img src={trophyPicture(b.picture)} alt="" style={inList(b.picture)} width={52} height={52} loading="lazy" className="shrink-0 brightness-[0.6] saturate-50" />
                <span className="min-w-0 flex-1">
                  <span className="block text-[17px] font-bold leading-tight">{b.name}</span>
                  <span className="mt-0.5 block text-[14.5px] leading-snug text-[#C9C4B8]">{b.description}</span>
                </span>
                <span className="w-[88px] shrink-0 text-right text-[14.5px] leading-tight text-[#C9C4B8]">
                  {b.soFar ?? "Not yet"}
                  {b.progress > 0 && (
                    <span className="mt-1.5 block h-1 overflow-hidden rounded-full bg-white/15" aria-hidden="true">
                      <span className="block h-full rounded-full bg-[#E8C98F]" style={{ width: `${b.progress * 100}%` }} />
                    </span>
                  )}
                </span>
              </button>
            </li>
          ))}
        </ul>
        {left.length > CLOSEST && (
          <button type="button" aria-expanded={showAll} onClick={() => setShowAll((v) => !v)} className={WORDS}>
            {showAll ? "Show fewer" : `Show all ${left.length} still to win`}
          </button>
        )}
      </div>

      <AnimatePresence>
        {open && (
          <BadgePopup
            badge={open}
            status={open.unlocked ? `Won ${open.unlockedAt ?? ""}`.trim() : `Still to win: ${(open.soFar ?? "not yet").replace(/^./, (c) => c.toLowerCase())}`}
            others={{ names: others, line: whoElseHasIt(others, open.unlocked) }}
            avatarMap={avatarMap}
            onClose={() => setOpen(null)}
          />
        )}
      </AnimatePresence>
    </section>
  );
}
