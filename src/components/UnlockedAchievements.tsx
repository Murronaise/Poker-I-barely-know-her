"use client";

import { useEffect, useMemo, useState, type CSSProperties } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { Award, Sparkles } from "lucide-react";
import PlayerAvatar from "@/components/PlayerAvatar";
import AchievementBurst from "@/components/AchievementBurst";
import BadgePopup from "@/components/BadgePopup";
import Picture from "@/components/Picture";
import { markCelebrated, uncelebrated, unlockKey } from "@/lib/achievement-celebrated";
import type { HistoricalGame } from "@/lib/historical-games";
import { newlyEarned, type Achievement, type NewlyEarned } from "@/lib/achievements";
import { NEON } from "@/lib/neon";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";
import { fetchSavedGames } from "@/lib/games-db";
import { fetchDeletedGameIds } from "@/lib/soft-delete-db";
import { getDeletedGameIds } from "@/lib/local-store";
import { getEffectiveHistoricalGamesWith } from "@/lib/game-store";
import { fetchAliasMap } from "@/lib/aliases-db";
import { applyAliasesToGames, canonicalisePlayerName, type AliasMap } from "@/lib/player-aliases";

type FinishedPlayer = {
  name: string;
  avatar_url?: string;
  buyIn: number;
  cashOut: number | null;
  foodSpend: number;
};

/** Every card here glows in its badge's colour, strongest behind the picture. */
const GLOW =
  "border border-[rgba(var(--c),0.42)] bg-black/30 bg-[radial-gradient(ellipse_60%_90%_at_14%_70%,rgba(var(--c),0.24),transparent_75%)]";
const colourOf = (badge: Achievement) => ({ "--c": NEON[badge.colour] }) as CSSProperties;

function UnlockCard({
  unlock,
  avatarUrl,
  index,
  reduceMotion,
}: {
  unlock: NewlyEarned;
  avatarUrl?: string;
  index: number;
  reduceMotion: boolean;
}) {
  const { achievement: badge, player } = unlock;
  return (
    <motion.li
      initial={reduceMotion ? false : { opacity: 0, y: 16, scale: 0.94 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      transition={{ delay: reduceMotion ? 0 : 0.25 + index * 0.18, type: "spring", stiffness: 260, damping: 22 }}
      style={colourOf(badge)}
      className={`flex items-center gap-4 rounded-2xl p-3 pr-4 shadow-[0_0_20px_rgba(var(--c),0.18)] backdrop-blur-xl ${GLOW}`}
    >
      <motion.div
        className="w-24 shrink-0"
        initial={reduceMotion ? false : { rotate: -25, scale: 0.4 }}
        animate={{ rotate: 0, scale: 1 }}
        transition={{ delay: reduceMotion ? 0 : 0.4 + index * 0.18, type: "spring", stiffness: 300, damping: 14 }}
      >
        <Picture name={badge.picture} eager className="h-24 w-full object-contain" />
      </motion.div>
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-2 text-sm font-semibold text-white/75">
          <PlayerAvatar name={player} avatarUrl={avatarUrl} size={26} className="shrink-0 rounded-full" />
          <span className="truncate">{player}</span>
        </div>
        <p className="mt-1.5 text-lg leading-tight font-black uppercase break-words">{badge.name}</p>
        <p className="mt-1 text-sm leading-snug text-pretty text-white/70">{badge.description}</p>
      </div>
    </motion.li>
  );
}

/** The badges earned tonight, on the screen at the end of a game. Shows nothing if there were none. */
export default function UnlockedAchievements({
  gameId,
  players,
  location,
}: {
  gameId: string;
  players: FinishedPlayer[];
  location: string;
}) {
  const reduceMotion = !!useReducedMotion();
  const [games, setGames] = useState<HistoricalGame[] | null>(null);
  const [aliases, setAliases] = useState<AliasMap>(() => new Map());

  useEffect(() => {
    let cancelled = false;
    const sb = createSupabaseBrowserClient();
    // Admin name merges, so "Tobby" and "Toby" are one player in these
    // rankings and unlocks. A failed read just means no merges.
    fetchAliasMap(sb).then((map) => {
      if (!cancelled) setAliases(map);
    });
    Promise.all([fetchDeletedGameIds(sb), fetchSavedGames(sb)])
      .then(([remoteDeleted, saved]) => {
        const deleted = new Set<string>([...remoteDeleted, ...getDeletedGameIds()]);
        return getEffectiveHistoricalGamesWith(deleted, saved);
      })
      .catch(() => getEffectiveHistoricalGamesWith(getDeletedGameIds()))
      .then((list) => {
        if (!cancelled) setGames(list);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const unlocks = useMemo<NewlyEarned[]>(() => {
    if (!games) return [];
    const now = new Date();
    const thisGame: HistoricalGame = {
      id: gameId,
      date: now.toISOString(),
      playedAt: now.toISOString(),
      duration: "",
      blinds: "",
      totalPot: players.reduce((s, p) => s + p.buyIn, 0),
      location,
      players: players.map((p) => ({
        name: p.name,
        buyIn: p.buyIn,
        cashOut: p.cashOut ?? 0,
        food: p.foodSpend,
      })),
    };
    const others = games.filter((g) => g && g.id !== gameId);
    const [merged] = applyAliasesToGames([thisGame], aliases);
    const mergedOthers = applyAliasesToGames(others, aliases);
    return newlyEarned(mergedOthers, [merged, ...mergedOthers]);
  }, [games, aliases, gameId, players, location]);

  // Play the confetti-and-chips burst once per unlock on this device, so
  // reopening the results screen doesn't replay it.
  const [burst, setBurst] = useState(false);
  useEffect(() => {
    const keys = unlocks.map((u) => unlockKey(gameId, u.player, u.achievement.id));
    if (uncelebrated(keys).length === 0) return;
    // Slight delay so the burst lands as the unlock cards start sliding in.
    const t = setTimeout(() => {
      markCelebrated(keys);
      setBurst(true);
    }, 250);
    return () => clearTimeout(t);
  }, [unlocks, gameId]);

  if (unlocks.length === 0) return null;
  const avatars = new Map(
    players.map((p) => [canonicalisePlayerName(p.name, aliases).toLowerCase(), p.avatar_url]),
  );

  return (
    <section className="mt-8" aria-labelledby="earned-tonight">
      {burst && <AchievementBurst onDone={() => setBurst(false)} />}
      <div className="flex items-center gap-3 mb-4">
        <div className="p-2.5 bg-yellow-400/10 rounded-xl border border-yellow-400/30 shrink-0 shadow-[0_0_20px_rgba(250,204,21,0.2)]">
          <Sparkles className="text-yellow-400" size={20} />
        </div>
        <div>
          <h2
            id="earned-tonight"
            className="text-xl md:text-2xl font-black tracking-tight uppercase leading-none"
          >
            Earned Tonight
          </h2>
          <p className="text-white/60 mt-1 text-sm md:text-base">New achievements from this game.</p>
        </div>
      </div>
      <ul className="grid grid-cols-1 md:grid-cols-2 gap-3">
        {unlocks.map((u, i) => (
          <UnlockCard
            key={`${u.player}-${u.achievement.id}`}
            unlock={u}
            avatarUrl={avatars.get(u.player.toLowerCase())}
            index={i}
            reduceMotion={reduceMotion}
          />
        ))}
      </ul>
    </section>
  );
}

/** The badges earned on one night, for that night's page. Tapping one says what it's for. */
export function EarnedThatNight({
  unlocks,
  avatarMap,
}: {
  unlocks: NewlyEarned[];
  avatarMap: Record<string, string>;
}) {
  const [open, setOpen] = useState<NewlyEarned | null>(null);
  if (unlocks.length === 0) return null;
  return (
    <section
      aria-labelledby="earned-that-night"
      className="mb-4 shrink-0 bg-white/5 backdrop-blur-xl border border-white/10 rounded-xl p-3"
    >
      <div className="flex items-center gap-2 mb-2.5">
        <Award size={14} className="text-yellow-400" aria-hidden="true" />
        <h2 id="earned-that-night" className="text-xs font-black tracking-widest uppercase text-white/60">
          Earned that night
        </h2>
      </div>
      <ul className="grid grid-cols-[repeat(auto-fill,minmax(9rem,1fr))] gap-2 md:grid-cols-[repeat(auto-fill,minmax(12rem,1fr))]">
        {unlocks.map((unlock) => {
          const { achievement: badge, player } = unlock;
          return (
            <li key={`${player}-${badge.id}`} className="@container">
              <button
                type="button"
                onClick={() => setOpen(unlock)}
                style={colourOf(badge)}
                className={`flex h-full min-h-[74px] w-full items-center gap-2 rounded-2xl p-1.5 pr-2 text-left transition-all hover:shadow-[0_0_20px_rgba(var(--c),0.3)] active:scale-[0.97] focus:outline-none focus-visible:ring-2 focus-visible:ring-white/60 ${GLOW}`}
              >
                {/* The picture gives way to a long word ("Centurion"), and a long player name is cut short. */}
                <Picture
                  name={badge.picture}
                  className="h-[62px] w-[clamp(2.75rem,33cqw,3.875rem)] min-w-0 object-contain"
                />
                <span className="min-w-min flex-1">
                  <span className="mb-1 flex w-0 min-w-full items-center gap-1.5 text-[13px] leading-tight text-white/75">
                    <PlayerAvatar name={player} avatarUrl={avatarMap[player]} size={20} className="shrink-0 rounded-full" />
                    <span className="truncate">{player}</span>
                  </span>
                  <span className="block text-[13px] leading-[1.15] font-black tracking-[0.02em] uppercase">
                    {badge.name}
                  </span>
                </span>
              </button>
            </li>
          );
        })}
      </ul>
      <AnimatePresence>
        {open && (
          <BadgePopup
            badge={open.achievement}
            status={`${open.player} earned it that night`}
            onClose={() => setOpen(null)}
          />
        )}
      </AnimatePresence>
    </section>
  );
}
