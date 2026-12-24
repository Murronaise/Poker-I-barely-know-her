"use client";

import { useEffect, useState, useCallback } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { motion, AnimatePresence } from "framer-motion";
import { Calendar, Check, X, ArrowRight } from "lucide-react";
import { toast } from "sonner";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";
import {
  Poll, PollOption, Rsvp, PollWithDetails, RsvpResponse,
  tallyPoll,
} from "@/lib/polls";
import { todayUk } from "@/lib/format";
import { fetchActiveLiveGame } from "@/lib/live-games-active";
import { refreshNextGameSafely } from "@/lib/refresh-shared-data";

const FRESH_LOGIN_KEY = "pt:freshLogin";
const SNOOZE_KEY = "pt:pollPromptSnoozedFor"; 

export function markFreshLogin() {
  if (typeof window === "undefined") return;
  try {
    sessionStorage.setItem(FRESH_LOGIN_KEY, "1");
  } catch {
  }
}

export default function PollLoginPrompt() {
  const supabase = createSupabaseBrowserClient();
  const [poll, setPoll] = useState<PollWithDetails | null>(null);
  const [promptOptions, setPromptOptions] = useState<PollOption[]>([]);
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [voted, setVoted] = useState<Record<string, RsvpResponse>>({});

  // It leaves with the page it's on, by its link or the phone's Back.
  const pathname = usePathname();
  const [page, setPage] = useState(pathname);
  if (page !== pathname) {
    setPage(pathname);
    setOpen(false);
  }

  const findRelevantPoll = useCallback(async (userId: string) => {
    // Find upcoming options (next 7 days) where the user hasn't voted.
    // UK-anchored "today" (E6) — this is a client component, so raw
    // `new Date()` would read the visitor's own device timezone, which can
    // disagree with the UK calendar day near midnight during BST.
    const today = todayUk();
    const inAWeek = new Date(today);
    inAWeek.setDate(inAWeek.getDate() + 7);

    const todayIso = toIsoDate(today);
    const inAWeekIso = toIsoDate(inAWeek);

    // The window can cross New Year, so it may need two yearly calendars.
    const yearIsos = Array.from(
      new Set([today, inAWeek].map((d) => `${d.getFullYear()}-01-01`)),
    );
    const { data: pollRows } = await supabase
      .from("polls")
      .select("*")
      .in("weekend_start_date", yearIsos)
      .order("weekend_start_date");
    const polls = (pollRows as Poll[] | null) ?? [];
    if (polls.length === 0) return null;

    const pollIds = polls.map((p) => p.id);
    // Only used for the snooze key: votes are written against each option's own poll.
    const promptId = pollIds.join(",");

    if (typeof window !== "undefined" && sessionStorage.getItem(SNOOZE_KEY) === promptId) {
      return null;
    }

    const [{ data: opts }, { data: rsvps }] = await Promise.all([
      supabase.from("poll_options").select("*").in("poll_id", pollIds).order("game_date"),
      // Only their own: it asks about nights they haven't answered.
      supabase.from("rsvps").select("*").in("poll_id", pollIds).eq("user_id", userId),
    ]);

    const pollWithDetails = {
      ...polls[0],
      id: promptId,
      options: (opts as PollOption[]) ?? [],
      rsvps: (rsvps as Rsvp[]) ?? [],
    };

    const upcomingOptions = pollWithDetails.options.filter(
      (o) => o.game_date >= todayIso && o.game_date <= inAWeekIso
    );

    const unvotedOptions = upcomingOptions.filter(o => 
      !pollWithDetails.rsvps.some(r => r.user_id === userId && r.poll_option_id === o.id)
    );

    if (unvotedOptions.length > 0) {
      setPromptOptions(unvotedOptions);
      return pollWithDetails;
    }

    return null;
  }, [supabase]);

  useEffect(() => {
    if (typeof window === "undefined") return;

    const fresh = sessionStorage.getItem(FRESH_LOGIN_KEY);
    // Not over "Is this your TV?": it waits for the next page load.
    if (!fresh || window.location.pathname.startsWith("/tv/")) return;
    sessionStorage.removeItem(FRESH_LOGIN_KEY);

    let cancelled = false;
    (async () => {
      const { data } = await supabase.auth.getUser();
      if (!data.user || cancelled) return;
      // While a game's on they've logged in to follow it, and this would sit
      // on top of the Watch button. It comes back the next time they log in.
      const [found, live] = await Promise.all([
        findRelevantPoll(data.user.id),
        fetchActiveLiveGame(supabase),
      ]);
      if (cancelled) return;
      if (found && !live) {
        setPoll(found);
        setOpen(true);
      }
    })();

    return () => { cancelled = true; };
  }, [supabase, findRelevantPoll]);

  const dismiss = () => {
    if (poll && typeof window !== "undefined") {
      try { sessionStorage.setItem(SNOOZE_KEY, poll.id); } catch { }
    }
    setOpen(false);
  };

  const setVote = async (optionId: string, response: RsvpResponse) => {
    if (!poll || busy) return;
    const pollId = poll.options.find((o) => o.id === optionId)?.poll_id;
    if (!pollId) return;
    setBusy(true);
    const previous = voted[optionId];
    try {
      const { data } = await supabase.auth.getUser();
      if (!data.user) {
        toast.error("You need to be logged in to vote.");
        return;
      }

      const current = voted[optionId];
      if (current === response) {
        const { error } = await supabase
          .from("rsvps")
          .delete()
          .eq("poll_id", pollId)
          .eq("poll_option_id", optionId)
          .eq("user_id", data.user.id);
        if (error) throw error;
        setVoted((v) => {
          const next = { ...v };
          delete next[optionId];
          return next;
        });
      } else {
        const { error: deleteError } = await supabase
          .from("rsvps")
          .delete()
          .eq("poll_id", pollId)
          .eq("poll_option_id", optionId)
          .eq("user_id", data.user.id);
        if (deleteError) throw deleteError;
        const { error: insertError } = await supabase.from("rsvps").insert({
          poll_id: pollId,
          poll_option_id: optionId,
          user_id: data.user.id,
          response,
        });
        if (insertError) throw insertError;
        setVoted((v) => ({ ...v, [optionId]: response }));
      }
      void refreshNextGameSafely();
    } catch (err) {
      setVoted((v) => {
        const next = { ...v };
        if (previous === undefined) delete next[optionId];
        else next[optionId] = previous;
        return next;
      });
      const msg = err instanceof Error ? err.message : "Couldn't save your vote.";
      toast.error(msg);
    } finally {
      setBusy(false);
    }
  };

  return (
    <AnimatePresence key={page}>
      {open && poll && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 z-[110] bg-black/80 backdrop-blur-md flex items-end sm:items-center justify-center p-4"
          onClick={dismiss}
        >
          <motion.div
            initial={{ y: 30, opacity: 0, scale: 0.96 }}
            animate={{ y: 0, opacity: 1, scale: 1 }}
            exit={{ y: 20, opacity: 0 }}
            transition={{ type: "spring", damping: 24, stiffness: 280 }}
            onClick={(e) => e.stopPropagation()}
            className="bg-[#0E1117] border border-[#39FF14]/30 rounded-2xl w-full max-w-md p-6 relative max-h-[90vh] overflow-y-auto shadow-[0_0_60px_rgba(57,255,20,0.15)]"
          >
            <button
              onClick={dismiss}
              aria-label="Close"
              className="absolute top-3 right-3 inline-flex items-center justify-center w-9 h-9 text-white/60 hover:text-white rounded-md hover:bg-white/5 transition-colors"
            >
              <X size={18} />
            </button>

            <div className="flex items-center gap-3 mb-4 pr-10">
              <div className="p-2 bg-[#39FF14]/10 rounded-lg border border-[#39FF14]/20">
                <Calendar className="text-[#39FF14]" size={20} />
              </div>
              <div className="min-w-0">
                <p className="text-xs font-black tracking-widest uppercase text-[#39FF14]">
                  Upcoming Games
                </p>
                <h2 className="text-xl font-black tracking-tight uppercase truncate">
                  Quick RSVP
                </h2>
              </div>
            </div>

            <p className="text-sm text-white/60 mb-5">
              You haven&apos;t voted for these upcoming dates. Let the group know if you can play.
            </p>

            <div className="space-y-3">
              {promptOptions.map((opt) => {
                const tally = tallyPoll(poll).get(opt.id);
                const myVote = voted[opt.id];
                return (
                  <div key={opt.id} className="bg-black/40 border border-white/10 rounded-lg p-3">
                    <div className="flex items-center justify-between gap-2 mb-2">
                      <div className="min-w-0">
                        <p className="text-sm font-bold text-white truncate">
                          {formatDateLong(opt.game_date)}
                        </p>
                        <p className="text-xs text-white/60">
                          {opt.start_time.slice(0, 5)}
                          {opt.is_bank_holiday && " · Bank holiday weekend"}
                        </p>
                      </div>
                      {tally && (
                        <p className="text-sm font-bold text-white/60 shrink-0">{tally.yes} in</p>
                      )}
                    </div>
                    <div className="mt-2">
                      <QuickVote label={myVote === "yes" ? "Cancel RSVP" : "RSVP Yes"} icon={myVote === "yes" ? <X size={13} /> : <Check size={13} />} active={myVote === "yes"}
                        color={myVote === "yes" ? "text-red-400 border-red-400/40" : "text-[#39FF14] border-[#39FF14]/40"} activeBg={myVote === "yes" ? "bg-red-400/20" : "bg-[#39FF14]/20"}
                        onClick={() => setVote(opt.id, "yes")} disabled={busy} />
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="flex items-center gap-2 mt-5">
              <button
                onClick={dismiss}
                className="flex-1 min-h-11 px-4 py-2.5 rounded-lg bg-white/5 hover:bg-white/10 border border-white/10 text-white/60 hover:text-white font-bold uppercase text-xs tracking-widest transition-colors"
              >
                Done
              </button>
              <Link
                href={`/games/poll`}
                onClick={() => setOpen(false)}
                className="flex-1 min-h-11 whitespace-nowrap inline-flex items-center justify-center gap-1 px-3 py-2.5 rounded-lg bg-[#39FF14]/20 hover:bg-[#39FF14]/30 border border-[#39FF14]/50 text-[#39FF14] font-black uppercase text-xs tracking-widest transition-colors"
              >
                All dates
                <ArrowRight size={12} />
              </Link>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

function QuickVote({
  label, icon, active, color, activeBg, onClick, disabled,
}: {
  label: string;
  icon: React.ReactNode;
  active: boolean;
  color: string;
  activeBg: string;
  onClick: () => void;
  disabled: boolean;
}) {
  return (
    <button
      onClick={onClick}
      disabled={disabled}
      className={`w-full inline-flex items-center justify-center gap-1 px-2 py-2 rounded-md border font-bold uppercase text-xs tracking-widest transition-colors disabled:opacity-50 disabled:cursor-not-allowed min-h-11 ${color} ${
        active ? activeBg : "bg-black/30 hover:bg-white/5"
      }`}
    >
      {icon}
      {label}
    </button>
  );
}

function formatDateLong(iso: string): string {
  return new Date(iso + "T00:00:00").toLocaleDateString("en-GB", {
    weekday: "long", day: "numeric", month: "long",
  });
}

// Reads back the local Y/M/D of whatever Date it's given — correct here only
// because todayUk() (used above) already anchors "today" to the UK calendar
// day before this runs, same convention as src/lib/bank-holidays.ts's
// toIsoDate.
function toIsoDate(d: Date): string {
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  const dd = String(d.getDate()).padStart(2, "0");
  return `${yyyy}-${mm}-${dd}`;
}
