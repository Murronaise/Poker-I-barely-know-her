"use client";

// Roadmap M3: a row of emoji reactions under a finished game's results
// (👍 🔥 😂 💰 😅). Tap one to add yours, tap again to take it back. Each emoji
// with at least one reaction shows a count, and glows green when you're one of
// the reactors. Hover/long-press shows who reacted.
//
// Two homes, same component:
//   * the end-of-game results screen (reactions fetched here in the browser)
//   * the game history page (server passes what it already fetched)
//
// Only players on the game's roster can react (the database decides, through
// is_player_in_game); everyone else just sees the counts. If the reactions
// table isn't there yet (migration not applied) nothing renders at all.

import { useEffect, useState } from "react";
import { toast } from "sonner";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";
import { useRemembered } from "@/lib/use-remembered";
import {
  addGameReaction,
  fetchGameReactions,
  removeGameReaction,
  summariseReactions,
  type GameReaction,
  type ReactionEmoji,
} from "@/lib/game-reactions-db";
import { plainError } from "@/lib/plain-error";

type Viewer = { userId: string; name: string };

export default function GameReactions({
  gameId,
  initialReactions,
}: {
  gameId: string;
  /** The history page passes what the server fetched (`null` = unavailable);
   * leave it out and the component fetches for itself. */
  initialReactions?: GameReaction[] | null;
}) {
  const [reactions, setReactions] = useState<GameReaction[] | null>(
    initialReactions === undefined ? null : initialReactions,
  );
  const [viewer, setViewer] = useRemembered<Viewer | null>("reactions viewer", null);
  // Is the viewer on this game's roster? Decided by the database.
  const [canReact, setCanReact] = useRemembered(`can react to ${gameId}`, false);
  const [pending, setPending] = useState<ReactionEmoji | null>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const sb = createSupabaseBrowserClient();
      const [fetched, userRes] = await Promise.all([
        initialReactions === undefined ? fetchGameReactions(sb, gameId) : Promise.resolve(undefined),
        sb.auth.getUser(),
      ]);
      if (cancelled) return;
      if (fetched !== undefined) setReactions(fetched);
      const user = userRes.data.user;
      if (!user) return;
      const { data } = await sb
        .from("users")
        .select("player_name")
        .eq("user_id", user.id)
        .maybeSingle();
      if (cancelled || !data?.player_name) return;
      setViewer({ userId: user.id, name: data.player_name as string });
      const { data: member } = await sb.rpc("is_player_in_game", { p_game_id: gameId });
      if (!cancelled) setCanReact(member === true);
    })().catch(() => {
      /* signed-out / offline: just show the counts */
    });
    return () => {
      cancelled = true;
    };
  }, [gameId, initialReactions, setCanReact, setViewer]);

  // Table not available yet (or still loading on the results screen).
  if (reactions === null) return null;

  const summary = summariseReactions(reactions, viewer?.userId ?? null);
  // Non-players only see emoji somebody actually used; players see all five
  // so they have something to tap.
  const shown = summary.filter((s) => canReact || s.count > 0);
  if (shown.length === 0) return null;

  const toggle = async (emoji: ReactionEmoji, mine: boolean) => {
    if (!viewer || !canReact || pending) return;
    setPending(emoji);
    const previous = reactions;
    // Optimistic: flip it now, put it back if the save fails.
    setReactions(
      mine
        ? reactions.filter((r) => !(r.userId === viewer.userId && r.emoji === emoji))
        : [
            ...reactions,
            { userId: viewer.userId, playerName: viewer.name, emoji, createdAt: new Date().toISOString() },
          ],
    );
    try {
      if (mine) await removeGameReaction(gameId, emoji);
      else await addGameReaction(gameId, emoji, viewer.name);
    } catch (err) {
      setReactions(previous);
      toast.error(plainError(err, "Couldn't save your reaction."));
    } finally {
      setPending(null);
    }
  };

  return (
    <section aria-label="Reactions" className="mt-7">
      <h2 className="mb-2.5 text-[19px] font-bold leading-tight">What people thought</h2>
      <div className="flex flex-wrap items-center gap-2">
        {shown.map((s) => {
          const who = s.names.length > 0 ? s.names.join(", ") : "Be the first";
          return (
            <button
              key={s.emoji}
              type="button"
              onClick={() => toggle(s.emoji, s.mine)}
              disabled={!canReact || pending !== null}
              aria-pressed={s.mine}
              aria-label={`${s.emoji} ${s.count} ${s.count === 1 ? "reaction" : "reactions"}${s.mine ? ", including yours" : ""}`}
              title={who}
              className={`min-h-[44px] min-w-[44px] px-3.5 inline-flex items-center justify-center gap-1.5 rounded-full border text-lg transition-all active:scale-95 disabled:cursor-default ${
                s.mine
                  ? "border-2 border-[#7DFF62] bg-[#7DFF62]/[0.14]"
                  : "border-white/20 enabled:hover:bg-white/[0.06]"
              }`}
            >
              <span aria-hidden="true">{s.emoji}</span>
              {s.count > 0 && (
                <span
                  className={`text-[15px] font-bold ${s.mine ? "text-[#7DFF62]" : "text-white"}`}
                >
                  {s.count}
                </span>
              )}
            </button>
          );
        })}
      </div>
    </section>
  );
}
