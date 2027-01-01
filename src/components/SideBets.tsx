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
import Link from "@/lib/groups/nav";
import { Dices, Plus, Trash2, Trophy } from "@/components/icons";
import { toast } from "sonner";
import PlayerAvatar from "@/components/PlayerAvatar";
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
import { plainError } from "@/lib/plain-error";

type Viewer = { name: string; isAdmin: boolean } | null;

const SUGGESTIONS = [
  "First to bust buys pizza",
  "Last one standing picks the next venue",
  "Biggest rebuyer buys the first round",
];

export default function SideBets({
  gameId,
  mode,
  initialBets,
  playerNames = [],
  avatarMap = {},
}: {
  gameId: string;
  mode: "live" | "history";
  /** History page passes what the server already fetched; live fetches itself. */
  initialBets?: SideBet[];
  /** Who can be picked as a winner (the game's players). */
  playerNames?: string[];
  avatarMap?: Record<string, string>;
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
      toast.error(plainError(err, "Couldn't add the bet."));
    } finally {
      setBusy(false);
    }
  };

  const saveResult = async (bet: SideBet, winner: string | null) => {
    setBusy(true);
    try {
      const updated = await resolveSideBet(bet.id, winner);
      setBets((prev) => prev.map((b) => (b.id === bet.id ? updated : b)));
      setEditing(null);
    } catch (err) {
      toast.error(plainError(err, "Couldn't save the result."));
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
      toast.error(plainError(err, "Couldn't remove the bet."));
    } finally {
      setBusy(false);
    }
  };

  return (
    <section
      aria-label="Side bets"
      className="bg-white/5 backdrop-blur-xl border border-white/10 rounded-2xl p-4 mb-4 shrink-0"
    >
      <div className="flex items-center gap-2 mb-1">
        <Dices size={20} className="shrink-0 text-cyan-300" aria-hidden="true" />
        <h2 className="text-lg font-black tracking-tight">Side bets</h2>
      </div>
      <p className="text-sm text-white/60 mb-3">
        For bragging rights. No money involved.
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
                    <p className="text-base font-bold text-white break-words">
                      {bet.description}
                    </p>
                    <p className="text-sm text-white/65 mt-0.5">Set by {bet.proposedByName}</p>
                  </div>
                  {isHost && mode === "live" && (
                    <button
                      type="button"
                      onClick={() => remove(bet)}
                      disabled={busy}
                      aria-label={`Remove bet: ${bet.description}`}
                      className="-mr-2 -mt-1.5 grid size-11 shrink-0 place-items-center rounded-lg text-white/60 transition-colors hover:bg-red-400/10 hover:text-red-400"
                    >
                      <Trash2 size={17} />
                    </button>
                  )}
                </div>

                {resolved && !isEditing && (
                  <div className="mt-2 flex items-center justify-between gap-2">
                    {bet.winnerName ? (
                      <span className="inline-flex min-w-0 items-center gap-2 text-[15px] font-black text-[#7DFF62]">
                        <PlayerAvatar name={bet.winnerName} avatarUrl={avatarMap[bet.winnerName]} size={28} className="shrink-0 rounded-full" />
                        <span className="truncate">{bet.winnerName} won</span>
                        <Trophy size={15} className="shrink-0" aria-hidden="true" />
                      </span>
                    ) : (
                      <span className="text-[15px] font-bold text-white/70">Nobody won</span>
                    )}
                    {isHost && mode === "history" && (
                      <button
                        type="button"
                        onClick={() => setEditing(bet.id)}
                        aria-label={`Change who won: ${bet.description}`}
                        className="min-h-11 shrink-0 px-2 text-sm font-bold text-white/70 underline underline-offset-4 transition-colors hover:text-white"
                      >
                        Change
                      </button>
                    )}
                  </div>
                )}

                {isHost && mode === "history" && (!resolved || isEditing) && (
                  <div className="mt-3" role="group" aria-label={`Who won: ${bet.description}`}>
                    <p className="mb-2 flex items-center justify-between text-sm font-bold text-white/70">
                      Who won?
                      {resolved && (
                        <button type="button" onClick={() => setEditing(null)} className="-my-3 min-h-11 px-2 underline underline-offset-4 hover:text-white">
                          Cancel
                        </button>
                      )}
                    </p>
                    <div className="flex flex-wrap gap-2">
                      {[...playerNames, null].map((n) => (
                        <button
                          key={n ?? "nobody"}
                          type="button"
                          disabled={busy}
                          onClick={() => void saveResult(bet, n)}
                          className="inline-flex min-h-11 max-w-full items-center gap-2 rounded-full border border-white/15 bg-white/5 py-1 pl-1.5 pr-4 text-[15px] font-bold transition-colors hover:border-[#7DFF62]/50 hover:bg-[#7DFF62]/10 disabled:opacity-50"
                        >
                          {n && <PlayerAvatar name={n} avatarUrl={avatarMap[n]} size={32} festiveHat="none" className="shrink-0 rounded-full" />}
                          <span className={`truncate ${n ? "" : "pl-2.5"}`}>{n ?? "Nobody"}</span>
                        </button>
                      ))}
                    </div>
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
                className="flex-1 min-w-0 bg-black/30 border border-white/10 rounded-lg px-3 min-h-11 text-base text-white placeholder:text-white/50 focus:outline-none focus:border-cyan-400/60"
              />
              <button
                type="submit"
                disabled={busy || draft.trim().length === 0}
                className="inline-flex items-center gap-1 px-4 min-h-11 rounded-lg bg-cyan-400/10 border border-cyan-400/40 text-cyan-300 font-black text-[15px] disabled:opacity-40 hover:bg-cyan-400/20 transition-colors shrink-0"
              >
                <Plus size={16} aria-hidden="true" /> Add
              </button>
            </form>
            <div className="flex flex-wrap gap-1.5 mt-2">
              {SUGGESTIONS.map((s) => (
                <button
                  key={s}
                  type="button"
                  onClick={() => setDraft(s)}
                  className="min-h-10 rounded-full border border-white/10 bg-white/5 px-3.5 text-left text-sm text-white/75 transition-colors hover:border-cyan-400/40 hover:text-white"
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
            <Link href={`/login?next=${encodeURIComponent(`/games/history/${gameId}`)}`} className="font-bold text-cyan-300 hover:underline">
              Log in
            </Link>{" "}
            to add a side bet.
          </p>
        ) : null)}
    </section>
  );
}
