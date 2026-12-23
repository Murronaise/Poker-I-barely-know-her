"use client";

// Roadmap R6: informal side-bets for the night. A small card where players
// add "first to bust buys pizza"-style props, and the host marks who won
// afterwards. Free text only: no odds, no money (see side-bets-db.ts).
//
// Two homes:
//   * "live"    - the watch page during/before a game: anyone signed in can add
//                 a bet; the host can remove one. Always shown.
//   * "history" - the finished-game page: shown only if there were bets. The
//                 host picks who won each one there.
//
// Who the viewer is (name, host or not) is looked up here in the browser so the
// card works unchanged on both pages. That only decides which buttons show;
// the database (RLS) is what actually refuses a non-host resolving a bet.

import { useEffect, useState } from "react";
import Link from "next/link";
import { Check, Dices, Pencil, Plus, Trash2, Trophy, X } from "lucide-react";
import { toast } from "sonner";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";
import { useRemembered } from "@/lib/use-remembered";
import {
  SIDE_BET_MAX,
  addSideBet,
  cleanSideBetText,
  deleteSideBet,
  fetchSideBets,
  resolveSideBet,
  sortSideBets,
  type SideBet,
} from "@/lib/side-bets-db";

type Viewer = { name: string; isAdmin: boolean } | null;

const SUGGESTIONS = [
  "First to bust buys pizza",
  "Last one standing picks the next venue",
  "Biggest rebuyer buys the first round",
];

const NO_WINNER = "__none__";

export default function SideBets({
  gameId,
  mode,
  initialBets,
  playerNames = [],
}: {
  gameId: string;
  mode: "live" | "history";
  /** History page passes what the server already fetched; live fetches itself. */
  initialBets?: SideBet[];
  /** Who can be picked as a winner (the game's players). */
  playerNames?: string[];
}) {
  const [bets, setBets] = useState<SideBet[]>(initialBets ?? []);
  const [viewer, setViewer] = useRemembered<Viewer>("side bets viewer", null);
  const [viewerLoaded, setViewerLoaded] = useState(false);
  // Is the viewer on this game's roster? Decided by the database
  // (is_player_in_game); only players may add a bet.
  const [inGame, setInGame] = useState(false);
  const [draft, setDraft] = useState("");
  const [busy, setBusy] = useState(false);
  const [editing, setEditing] = useState<string | null>(null);
  const [pick, setPick] = useState<string>("");

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const sb = createSupabaseBrowserClient();
      const [betsRes, userRes] = await Promise.all([
        initialBets ? Promise.resolve(null) : fetchSideBets(sb, gameId),
        sb.auth.getUser(),
      ]);
      if (cancelled) return;
      if (betsRes) setBets(betsRes);
      const user = userRes.data.user;
      if (user) {
        const { data } = await sb
          .from("users")
          .select("player_name, is_admin")
          .eq("user_id", user.id)
          .maybeSingle();
        if (!cancelled && data?.player_name) {
          setViewer({ name: data.player_name as string, isAdmin: Boolean(data.is_admin) });
          const { data: member } = await sb.rpc("is_player_in_game", { p_game_id: gameId });
          if (!cancelled) setInGame(member === true);
        }
      }
      if (!cancelled) setViewerLoaded(true);
    })().catch(() => {
      if (!cancelled) setViewerLoaded(true);
    });
    return () => {
      cancelled = true;
    };
  }, [gameId, initialBets, setViewer]);

  const sorted = sortSideBets(bets);
  const isHost = Boolean(viewer?.isAdmin);

  // On the finished-game page there is nothing to show unless a bet was made.
  if (mode === "history" && sorted.length === 0) return null;

  const add = async (text: string) => {
    if (!viewer) return;
    const cleaned = cleanSideBetText(text);
    if (!cleaned.ok) {
      toast.error(cleaned.error);
      return;
    }
    setBusy(true);
    try {
      const bet = await addSideBet(gameId, cleaned.text, viewer.name);
      setBets((prev) => [...prev, bet]);
      setDraft("");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Couldn't add the bet.");
    } finally {
      setBusy(false);
    }
  };

  const saveResult = async (bet: SideBet) => {
    if (!pick) return;
    setBusy(true);
    try {
      const updated = await resolveSideBet(bet.id, pick === NO_WINNER ? null : pick);
      setBets((prev) => prev.map((b) => (b.id === bet.id ? updated : b)));
      setEditing(null);
      setPick("");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Couldn't save the result.");
    } finally {
      setBusy(false);
    }
  };

  const remove = async (bet: SideBet) => {
    setBusy(true);
    try {
      await deleteSideBet(bet.id);
      setBets((prev) => prev.filter((b) => b.id !== bet.id));
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Couldn't remove the bet.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <section
      aria-label="Side bets"
      className="bg-white/5 backdrop-blur-xl border border-yellow-400/20 rounded-2xl p-4 mb-4 shrink-0"
    >
      <div className="flex items-center gap-2 mb-1">
        <div className="p-1.5 rounded-lg bg-yellow-400/10 border border-yellow-400/30 shrink-0">
          <Dices size={14} className="text-yellow-400" />
        </div>
        <h2 className="text-sm md:text-base font-black tracking-widest uppercase text-yellow-400">
          Side bets
        </h2>
      </div>
      <p className="text-sm text-white/60 mb-3">
        Just for fun, bragging rights only. No money involved.
      </p>

      {sorted.length === 0 ? (
        <p className="text-sm text-white/60 mb-3">No side bets yet. Be the first to set one.</p>
      ) : (
        <ul className="flex flex-col gap-2 mb-3">
          {sorted.map((bet) => {
            const resolved = Boolean(bet.resolvedAt);
            const isEditing = editing === bet.id;
            return (
              <li
                key={bet.id}
                className="rounded-xl bg-black/20 border border-white/10 px-3 py-2.5"
              >
                <div className="flex items-start gap-2">
                  <div className="flex-1 min-w-0">
                    <p className="text-sm md:text-base font-bold text-white break-words">
                      {bet.description}
                    </p>
                    <p className="text-xs text-white/55 mt-0.5">Set by {bet.proposedByName}</p>
                  </div>
                  {isHost && mode === "live" && (
                    <button
                      type="button"
                      onClick={() => remove(bet)}
                      disabled={busy}
                      aria-label={`Remove bet: ${bet.description}`}
                      className="p-1.5 rounded-lg text-white/55 hover:text-red-400 hover:bg-red-400/10 transition-colors shrink-0"
                    >
                      <Trash2 size={14} />
                    </button>
                  )}
                </div>

                {resolved && !isEditing && (
                  <div className="flex items-center justify-between gap-2 mt-2">
                    {bet.winnerName ? (
                      <span className="inline-flex items-center gap-1.5 text-xs font-black tracking-widest uppercase text-[#39FF14] bg-[#39FF14]/10 border border-[#39FF14]/30 rounded-md px-2 py-1">
                        <Trophy size={12} aria-hidden="true" />
                        Won by {bet.winnerName}
                      </span>
                    ) : (
                      <span className="text-xs font-bold tracking-widest uppercase text-white/60 bg-white/5 border border-white/10 rounded-md px-2 py-1">
                        No winner
                      </span>
                    )}
                    {isHost && mode === "history" && (
                      <button
                        type="button"
                        onClick={() => {
                          setEditing(bet.id);
                          setPick(bet.winnerName ?? NO_WINNER);
                        }}
                        className="inline-flex items-center gap-1 text-xs font-bold uppercase tracking-widest text-white/55 hover:text-yellow-400 transition-colors"
                      >
                        <Pencil size={11} /> Change
                      </button>
                    )}
                  </div>
                )}

                {isHost && mode === "history" && (!resolved || isEditing) && (
                  <div className="flex flex-wrap items-center gap-2 mt-2">
                    <label className="sr-only" htmlFor={`winner-${bet.id}`}>
                      Who won?
                    </label>
                    <select
                      id={`winner-${bet.id}`}
                      value={editing === bet.id ? pick : ""}
                      onChange={(e) => {
                        setEditing(bet.id);
                        setPick(e.target.value);
                      }}
                      className="flex-1 min-w-[10rem] bg-black/30 border border-white/10 rounded-lg px-2.5 py-1.5 text-sm text-white focus:outline-none focus:border-yellow-400/50"
                    >
                      <option value="">Who won?</option>
                      {playerNames.map((n) => (
                        <option key={n} value={n}>
                          {n}
                        </option>
                      ))}
                      <option value={NO_WINNER}>No winner</option>
                    </select>
                    <button
                      type="button"
                      onClick={() => saveResult(bet)}
                      disabled={busy || editing !== bet.id || !pick}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#39FF14]/10 border border-[#39FF14]/40 text-[#39FF14] font-bold text-xs uppercase tracking-widest disabled:opacity-30 hover:bg-[#39FF14]/20 transition-colors"
                    >
                      <Check size={13} /> Save
                    </button>
                    {resolved && (
                      <button
                        type="button"
                        onClick={() => {
                          setEditing(null);
                          setPick("");
                        }}
                        aria-label="Cancel"
                        className="p-1.5 rounded-lg text-white/55 hover:text-white transition-colors"
                      >
                        <X size={14} />
                      </button>
                    )}
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}

      {mode === "live" &&
        (viewer && inGame ? (
          <div>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void add(draft);
              }}
              className="flex items-center gap-2"
            >
              <input
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                maxLength={SIDE_BET_MAX}
                placeholder="e.g. first to bust buys pizza"
                aria-label="Describe a side bet"
                className="flex-1 min-w-0 bg-black/30 border border-white/10 rounded-lg px-3 py-2 text-sm text-white placeholder:text-white/50 focus:outline-none focus:border-yellow-400/50"
              />
              <button
                type="submit"
                disabled={busy || draft.trim().length === 0}
                className="inline-flex items-center gap-1 px-3 py-2 rounded-lg bg-yellow-400/10 border border-yellow-400/40 text-yellow-400 font-bold text-xs uppercase tracking-widest disabled:opacity-30 hover:bg-yellow-400/20 transition-colors shrink-0"
              >
                <Plus size={14} /> Add
              </button>
            </form>
            <div className="flex flex-wrap gap-1.5 mt-2">
              {SUGGESTIONS.map((s) => (
                <button
                  key={s}
                  type="button"
                  onClick={() => setDraft(s)}
                  className="text-xs text-white/60 hover:text-yellow-400 bg-white/5 hover:bg-yellow-400/10 border border-white/10 hover:border-yellow-400/30 rounded-full px-2.5 py-1 transition-colors"
                >
                  {s}
                </button>
              ))}
            </div>
          </div>
        ) : viewerLoaded && viewer ? (
          <p className="text-sm text-white/60">Only players in this game can add side bets.</p>
        ) : viewerLoaded ? (
          <p className="text-sm text-white/60">
            <Link href="/login" className="text-yellow-400 font-bold hover:underline">
              Log in
            </Link>{" "}
            to add a side bet.
          </p>
        ) : null)}
    </section>
  );
}
