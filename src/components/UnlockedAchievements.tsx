"use client";

import { useEffect, useMemo, useState } from "react";
import { motion, useReducedMotion } from "framer-motion";
import { Award, Sparkles } from "lucide-react";
import PlayerAvatar from "@/components/PlayerAvatar";
import AchievementBurst from "@/components/AchievementBurst";
import { markCelebrated, uncelebrated, unlockKey } from "@/lib/achievement-celebrated";
import {
  ACHIEVEMENT_ICONS,
  ACHIEVEMENT_THEME_TOKENS,
} from "@/components/AchievementsGrid";
import type { HistoricalGame } from "@/lib/historical-games";
import { newlyEarned, type NewlyEarned } from "@/lib/achievements";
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
  const { achievement: a } = unlock;
  const Icon = ACHIEVEMENT_ICONS[a.iconKey];
  const tokens = ACHIEVEMENT_THEME_TOKENS[a.theme];
  return (
    <motion.li
      initial={reduceMotion ? false : { opacity: 0, y: 16, scale: 0.94 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      transition={{ delay: reduceMotion ? 0 : 0.25 + index * 0.18, type: "spring", stiffness: 260, damping: 22 }}
      className={`flex items-center gap-3 rounded-2xl border bg-black/30 backdrop-blur-xl p-3 ${tokens.ring}`}
    >
      <PlayerAvatar
        name={unlock.player}
        avatarUrl={avatarUrl}
        size={40}
        className="rounded-full border-2 border-white/20"
      />
      <div className="min-w-0 flex-1">
        <p className="text-xs font-bold tracking-widest uppercase text-white/60 truncate">
          {unlock.player}
        </p>
        <p className="text-sm md:text-base font-black tracking-wider uppercase text-white/90 leading-tight break-words">
          {a.name}
        </p>
        <p className="text-[13px] text-white/65 leading-snug line-clamp-2">{a.description}</p>
      </div>
      <motion.div
        className={`p-2 rounded-xl shrink-0 ${tokens.bg}`}
        initial={reduceMotion ? false : { rotate: -25, scale: 0.4 }}
        animate={{ rotate: 0, scale: 1 }}
        transition={{ delay: reduceMotion ? 0 : 0.4 + index * 0.18, type: "spring", stiffness: 300, damping: 14 }}
      >
        <Icon size={20} className={tokens.iconColor} />
      </motion.div>
    </motion.li>
  );
}

/** Live end-screen "Unlocked tonight" section. Renders nothing if no unlocks. */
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
    <section className="mt-8" aria-labelledby="unlocked-tonight-title">
      {burst && <AchievementBurst onDone={() => setBurst(false)} />}
      <div className="flex items-center gap-3 mb-4">
        <div className="p-2.5 bg-yellow-400/10 rounded-xl border border-yellow-400/30 shrink-0 shadow-[0_0_20px_rgba(250,204,21,0.2)]">
          <Sparkles className="text-yellow-400" size={20} />
        </div>
        <div>
          <h2
            id="unlocked-tonight-title"
            className="text-xl md:text-2xl font-black tracking-tight uppercase leading-none"
          >
            Unlocked Tonight
          </h2>
          <p className="text-white/60 mt-1 text-sm md:text-base">New achievements earned this game.</p>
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

/** Compact row for the game history page (unlocks computed server-side). */
export function UnlockedThisGameRow({
  unlocks,
  avatarMap,
}: {
  unlocks: NewlyEarned[];
  avatarMap: Record<string, string>;
}) {
  if (unlocks.length === 0) return null;
  return (
    <section
      aria-label="Unlocked this game"
      className="mb-4 shrink-0 bg-white/5 backdrop-blur-xl border border-white/10 rounded-xl p-3"
    >
      <div className="flex items-center gap-2 mb-2">
        <Award size={14} className="text-yellow-400" />
        <h2 className="text-xs font-black tracking-widest uppercase text-white/60">Unlocked this game</h2>
      </div>
      <ul className="flex flex-wrap gap-2">
        {unlocks.map((u) => {
          const Icon = ACHIEVEMENT_ICONS[u.achievement.iconKey];
          const tokens = ACHIEVEMENT_THEME_TOKENS[u.achievement.theme];
          return (
            <li
              key={`${u.player}-${u.achievement.id}`}
              title={u.achievement.description}
              className={`flex items-center gap-2 rounded-full border bg-black/30 pl-1 pr-3 py-1 ${tokens.ring}`}
            >
              <PlayerAvatar
                name={u.player}
                avatarUrl={avatarMap[u.player]}
                size={24}
                className="rounded-full"
              />
              <Icon size={13} className={tokens.iconColor} />
              <span className="text-xs font-bold tracking-wider uppercase text-white/80">
                {u.player} · {u.achievement.name}
              </span>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
