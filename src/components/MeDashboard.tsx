"use client";

// Personal dashboard at the top of the Me tab: next game + RSVP, form, and a
// link to the full profile. The money card is <AccountBalance>, rendered by
// the page alongside these.

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { motion } from "framer-motion";
import { toast } from "sonner";
import { CalendarDays, CalendarPlus, ChevronRight, Check, HelpCircle, X, Activity } from "lucide-react";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";
import { type Poll, type PollOption, type Rsvp, type RsvpResponse } from "@/lib/polls";
import { saveRsvp } from "@/lib/rsvp-client";
import { formatMoney } from "@/lib/money";
import { isWin, isLoss } from "@/lib/win-rule";
import { type HistoricalGame } from "@/lib/historical-games";
import Sparkline from "@/components/Sparkline";
import { Skeleton } from "@/components/Skeleton";
import PlayerAvatar from "@/components/PlayerAvatar";
import { fetchVotersWithAvatars, type VoterAvatar } from "@/lib/player-avatars";

const CARD = "bg-white/5 backdrop-blur-xl border border-white/10 rounded-2xl p-5 md:p-6";

function toIso(d: Date): string {
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  const dd = String(d.getDate()).padStart(2, "0");
  return `${d.getFullYear()}-${mm}-${dd}`;
}

const RSVP_BUTTONS: { value: RsvpResponse; label: string; icon: typeof Check; on: string }[] = [
  { value: "yes", label: "Yes", icon: Check, on: "bg-[#39FF14]/25 border-[#39FF14]/60 text-[#39FF14]" },
  { value: "maybe", label: "Maybe", icon: HelpCircle, on: "bg-yellow-400/20 border-yellow-400/50 text-yellow-400" },
  { value: "no", label: "No", icon: X, on: "bg-red-500/20 border-red-500/50 text-red-400" },
];

type NextGame = {
  option: PollOption;
  confirmed: boolean;
  yes: number;
  maybe: number;
  yesUserIds: string[];
};

export function NextGameCard({ userId }: { userId: string }) {
  const [loading, setLoading] = useState(true);
  const [options, setOptions] = useState<PollOption[]>([]);
  const [rsvps, setRsvps] = useState<Rsvp[]>([]);
  const [confirmedDates, setConfirmedDates] = useState<Set<string>>(() => new Set());
  const [busy, setBusy] = useState(false);
  // Yes-voters for the next game, resolved to name + avatar for a face stack.
  const [voters, setVoters] = useState<VoterAvatar[]>([]);

  const load = useCallback(async () => {
    const sb = createSupabaseBrowserClient();
    try {
      const year = new Date().getFullYear();
      const { data: polls } = await sb
        .from("polls")
        .select("id")
        .in("weekend_start_date", [`${year}-01-01`, `${year + 1}-01-01`]);
      const pollIds = ((polls ?? []) as Pick<Poll, "id">[]).map((p) => p.id);
      if (pollIds.length === 0) {
        setOptions([]);
        setRsvps([]);
        return;
      }
      const [{ data: opts }, { data: rs }, { data: conf }] = await Promise.all([
        sb.from("poll_options").select("*").in("poll_id", pollIds).gte("game_date", toIso(new Date())).order("game_date"),
        sb.from("rsvps").select("*").in("poll_id", pollIds),
        // Missing table just means nothing is confirmed.
        sb.from("push_sends").select("ref").eq("kind", "game-confirmed"),
      ]);
      setOptions((opts as PollOption[]) ?? []);
      setRsvps((rs as Rsvp[]) ?? []);
      setConfirmedDates(new Set(((conf ?? []) as { ref: string }[]).map((r) => r.ref)));
    } catch {
      // Leave the card in its empty state.
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const t = setTimeout(() => { void load(); }, 0);
    return () => clearTimeout(t);
  }, [load]);

  const next = useMemo<NextGame | null>(() => {
    const tally = (id: string) => {
      const forOpt = rsvps.filter((r) => r.poll_option_id === id);
      const yesRsvps = forOpt.filter((r) => r.response === "yes");
      return {
        yes: yesRsvps.length,
        maybe: forOpt.filter((r) => r.response === "maybe").length,
        yesUserIds: yesRsvps.map((r) => r.user_id),
      };
    };
    // Options are already sorted by date ascending.
    const confirmed = options.find((o) => confirmedDates.has(o.game_date));
    if (confirmed) return { option: confirmed, confirmed: true, ...tally(confirmed.id) };
    // Nothing locked in yet: the soonest date people are voting yes on.
    const leading = options.find((o) => tally(o.id).yes > 0);
    if (leading) return { option: leading, confirmed: false, ...tally(leading.id) };
    return null;
  }, [options, rsvps, confirmedDates]);

  const mine = next ? rsvps.find((r) => r.poll_option_id === next.option.id && r.user_id === userId) : undefined;

  // Resolve the next game's yes-voters to name + avatar whenever they change.
  useEffect(() => {
    let cancelled = false;
    const ids = next?.yesUserIds ?? [];
    // Resolve through a promise either way (even the empty case) so every
    // setState below happens in a microtask callback, never synchronously
    // in the effect body.
    const resolved = ids.length === 0
      ? Promise.resolve<VoterAvatar[]>([])
      : fetchVotersWithAvatars(createSupabaseBrowserClient(), ids);
    resolved
      .then((v) => {
        if (cancelled) return;
        setVoters([...v].sort((a, b) => a.name.localeCompare(b.name)));
      })
      .catch(() => {
        if (!cancelled) setVoters([]);
      });
    return () => {
      cancelled = true;
    };
    // next.yesUserIds is a fresh array each render; compare by content so this
    // only re-fetches when who's-in actually changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [next?.option.id, next?.yesUserIds.join(",")]);

  const vote = async (response: RsvpResponse) => {
    if (!next || busy) return;
    setBusy(true);
    const before = rsvps;
    // Optimistic, same toggle rules as the calendar.
    if (mine && mine.response === response) {
      setRsvps(rsvps.filter((r) => r.id !== mine.id));
    } else if (mine) {
      setRsvps(rsvps.map((r) => (r.id === mine.id ? { ...r, response } : r)));
    } else {
      setRsvps([
        ...rsvps,
        {
          id: `temp-${next.option.id}-${userId}`,
          poll_id: next.option.poll_id,
          poll_option_id: next.option.id,
          user_id: userId,
          response,
          created_at: "",
          updated_at: "",
        },
      ]);
    }
    try {
      await saveRsvp(createSupabaseBrowserClient(), {
        existing: mine,
        pollId: next.option.poll_id,
        optionId: next.option.id,
        userId,
        response,
      });
      await load();
    } catch {
      toast.error("Failed to save RSVP");
      setRsvps(before);
    } finally {
      setBusy(false);
    }
  };

  const dateLabel = next
    ? new Date(`${next.option.game_date}T00:00:00`).toLocaleDateString("en-GB", {
        weekday: "long", day: "numeric", month: "long",
      })
    : "";
  const time = next?.option.start_time?.slice(0, 5);

  return (
    <section id="next-game" aria-labelledby="next-game-heading" className={`${CARD} scroll-mt-4`}>
      <div className="flex items-center justify-between gap-2 mb-1">
        <div className="flex items-center gap-2">
          <CalendarDays size={18} className="text-[#39FF14]" aria-hidden="true" />
          <h2 id="next-game-heading" className="text-lg font-black uppercase">Next game</h2>
        </div>
        <Link
          href="/games/poll"
          className="text-xs font-bold tracking-widest uppercase text-white/60 hover:text-[#39FF14] transition-colors"
        >
          Calendar →
        </Link>
      </div>

      {loading ? (
        <div className="mt-3 space-y-3" aria-busy="true">
          <Skeleton className="h-8 w-56" />
          <Skeleton className="h-11" />
        </div>
      ) : !next ? (
        <p className="text-sm text-white/60 mt-2">
          Nothing scheduled yet. Check the calendar to vote on dates.
        </p>
      ) : (
        <>
          <p className="mt-2 text-xl md:text-2xl font-black tracking-tight">
            {dateLabel}
            {time && <span className="text-white/55 font-bold"> · {time}</span>}
          </p>
          <div className="flex items-center gap-2 mt-1 flex-wrap">
            <p className="text-xs text-white/55">
              {next.confirmed ? (
                <span className="text-[#39FF14] font-bold uppercase tracking-widest">Confirmed</span>
              ) : (
                <span className="text-cyan-400 font-bold uppercase tracking-widest">Vote open</span>
              )}
              {` · ${next.yes} in${next.maybe > 0 ? `, ${next.maybe} maybe` : ""}`}
              {" · "}
              {mine ? `You said ${mine.response}` : "You haven't replied"}
            </p>
            {voters.length > 0 && (
              <span className="flex -space-x-1.5 shrink-0">
                {voters.slice(0, 5).map((v) => (
                  <PlayerAvatar
                    key={v.userId}
                    name={v.name}
                    avatarUrl={v.avatarUrl}
                    size={20}
                    className="rounded-full border border-[#0E1117]"
                  />
                ))}
                {voters.length > 5 && (
                  <span className="size-5 rounded-full bg-white/10 border border-[#0E1117] flex items-center justify-center text-[10px] font-bold text-white/60 shrink-0">
                    +{voters.length - 5}
                  </span>
                )}
              </span>
            )}
          </div>
          <div className="mt-4 grid grid-cols-3 gap-2" role="group" aria-label="Your RSVP">
            {RSVP_BUTTONS.map((b) => {
              const active = mine?.response === b.value;
              return (
                <button
                  key={b.value}
                  type="button"
                  onClick={() => { void vote(b.value); }}
                  disabled={busy}
                  aria-pressed={active}
                  className={`min-h-11 inline-flex items-center justify-center gap-1.5 rounded-lg border text-xs md:text-sm font-black uppercase tracking-widest transition-colors disabled:opacity-60 ${
                    active ? b.on : "bg-white/5 border-white/10 text-white/70 hover:bg-white/10 hover:border-white/30"
                  }`}
                >
                  <b.icon size={15} aria-hidden="true" />
                  {b.label}
                </button>
              );
            })}
          </div>
          <a
            href="/api/calendar.ics"
            target="_blank"
            rel="noopener noreferrer"
            className="mt-3 inline-flex items-center gap-2 min-h-11 px-4 rounded-lg bg-white/5 border border-white/10 hover:border-[#39FF14]/50 text-xs font-bold tracking-widest uppercase text-white/70 hover:text-[#39FF14] transition-colors"
          >
            <CalendarPlus size={15} className="text-[#39FF14]" aria-hidden="true" />
            Add to my calendar
          </a>
        </>
      )}
    </section>
  );
}

export function FormCard({
  games,
  gamesLoaded,
  keys,
}: {
  games: HistoricalGame[];
  gamesLoaded: boolean;
  /** Lower-cased roster names (player name + aliases); null while loading. */
  keys: string[] | null;
}) {

  // Newest first (games arrive most-recent-first).
  const sessions = useMemo(() => {
    if (!keys) return [];
    const out: { id: string; date: string; net: number }[] = [];
    for (const g of games) {
      const p = g.players.find((pl) => keys.includes(pl.name.toLowerCase()));
      if (p) out.push({ id: g.id, date: g.date, net: p.cashOut - p.buyIn });
    }
    return out;
  }, [games, keys]);

  const loading = !gamesLoaded || keys === null;
  const last = sessions[0];
  const recent = sessions.slice(0, 5);
  const chrono = [...recent].reverse();
  const cumulative = chrono.reduce<number[]>((acc, s) => {
    acc.push((acc.length ? acc[acc.length - 1] : 0) + s.net);
    return acc;
  }, []);
  const recentTotal = recent.reduce((n, s) => n + s.net, 0);

  return (
    <section aria-labelledby="form-heading" className={CARD}>
      <div className="flex items-center gap-2 mb-1">
        <Activity size={18} className="text-cyan-400" aria-hidden="true" />
        <h2 id="form-heading" className="text-lg font-black uppercase">Form</h2>
      </div>

      {loading ? (
        <div className="mt-3 space-y-3" aria-busy="true">
          <Skeleton className="h-9 w-40" />
          <Skeleton className="h-8" />
        </div>
      ) : !last ? (
        <p className="text-sm text-white/60 mt-2">No sessions yet.</p>
      ) : (
        <>
          <Link
            href={`/games/history/${encodeURIComponent(last.id)}`}
            className="group mt-2 flex items-center justify-between gap-3"
          >
            <div className="min-w-0">
              <p className="text-xs font-black tracking-widest uppercase text-white/55">Last result</p>
              <p className={`text-2xl md:text-3xl font-black tabular-nums ${last.net >= 0 ? "text-[#39FF14]" : "text-red-400"}`}>
                {formatMoney(last.net, { signed: true })}
              </p>
              <p className="text-xs text-white/55 truncate group-hover:text-[#39FF14] transition-colors">{last.date}</p>
            </div>
            <ChevronRight size={18} className="text-white/50 group-hover:text-[#39FF14] transition-colors shrink-0" aria-hidden="true" />
          </Link>

          <div className="mt-4 pt-4 border-t border-white/5 flex items-center justify-between gap-3">
            <div>
              <p className="text-xs font-black tracking-widest uppercase text-white/55 mb-1.5">
                Last {recent.length} session{recent.length === 1 ? "" : "s"}
              </p>
              <div className="flex items-center gap-1.5">
                {chrono.map((s, i) => (
                  <motion.span
                    key={s.id}
                    initial={{ opacity: 0, scale: 0.6 }}
                    animate={{ opacity: 1, scale: 1 }}
                    transition={{ delay: i * 0.06 }}
                    title={`${s.date}: ${formatMoney(s.net, { signed: true })}`}
                    className={`w-6 h-6 rounded-md text-xs font-black flex items-center justify-center border ${
                      isWin(s.net)
                        ? "bg-[#39FF14]/15 border-[#39FF14]/40 text-[#39FF14]"
                        : isLoss(s.net)
                          ? "bg-red-500/15 border-red-500/40 text-red-400"
                          : "bg-white/10 border-white/20 text-white/60"
                    }`}
                  >
                    {isWin(s.net) ? "W" : isLoss(s.net) ? "L" : "–"}
                  </motion.span>
                ))}
              </div>
            </div>
            <div className="flex flex-col items-end gap-1">
              {cumulative.length >= 2 && (
                <Sparkline data={cumulative} positive={recentTotal >= 0} width={84} height={26} />
              )}
              <span className={`text-xs font-black tabular-nums ${recentTotal >= 0 ? "text-[#39FF14]" : "text-red-400"}`}>
                {formatMoney(recentTotal, { signed: true })}
              </span>
            </div>
          </div>
        </>
      )}
    </section>
  );
}
