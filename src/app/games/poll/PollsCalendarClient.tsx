"use client";

import { SkeletonCard } from "@/components/Skeleton";
import LoadErrorNotice from "@/components/LoadErrorNotice";

import { getSignedInUser } from "@/lib/supabase/current-user";
import { useState, useEffect, useMemo, useCallback, useRef } from "react";
import Link from "next/link";
import { motion, useReducedMotion } from "framer-motion";
import {
  Calendar as CalendarIcon, Lock, ShieldAlert, Users, Trophy, Send, Loader2,
  Check, HelpCircle, X, Star, ChevronDown, Info,
} from "lucide-react";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";
import { lookupIsAdmin } from "@/lib/auth";
import { Poll, PollOption, Rsvp, PollWithDetails, RsvpResponse, OptionTally, tallyPoll, currentOrNextBoundaryPair, overlayPendingVotes, planVoteChange, type PendingVote, type VoteIntent } from "@/lib/polls";
import { toast } from "sonner";
import { fetchPlayerAvatars } from "@/lib/player-avatars";
import { optimizedAvatarSrc } from "@/components/PlayerAvatar";
import { buildWhatsAppReminder } from "@/lib/poll-reminder";
import { posterVersion } from "@/lib/poster-version";
import { todayUk } from "@/lib/format";
import LockInFlourish from "./LockInFlourish";
import { finishLockIn, noteLocked, noteLockedDates, noteUnlocked, pendingLockIns } from "./lock-in-memory";

/** Put `next` (or nothing) in place of this user's rsvp on one option, leaving every other rsvp as it is. */
function setMyRsvp(rsvps: Rsvp[], userId: string, optionId: string, next: Rsvp | null): Rsvp[] {
  const idx = rsvps.findIndex((r) => r.user_id === userId && r.poll_option_id === optionId);
  if (idx < 0) return next ? [...rsvps, next] : rsvps;
  const out = rsvps.slice();
  if (next) out[idx] = next;
  else out.splice(idx, 1);
  return out;
}

const POSTER_REGEN_DEBOUNCE_MS = 2000;
const POSTER_MAX_AGE_MS = 60_000;
const POSTER_LOAD_FAILED = "Couldn't load the poll — try again";

type UserMap = Record<string, { player_name: string; avatar_url: string | null }>;

const NO_DATES: ReadonlySet<string> = new Set();

export default function PollsCalendarClient() {
  const supabase = createSupabaseBrowserClient();

  const [baseDate, setBaseDate] = useState(() => {
    const d = todayUk();
    d.setDate(1);
    return d;
  });
  const [pollsAggregated, setPollsAggregated] = useState<PollWithDetails | null>(null);
  // Always the newest poll data. The "Undo" button on a vote toast runs long after the render that made
  // it, so it must read votes from here, not from the copy it was created with (that was BUG11).
  const pollsRef = useRef<PollWithDetails | null>(null);
  useEffect(() => {
    pollsRef.current = pollsAggregated;
  }, [pollsAggregated]);
  // Distinguishes "the calendar genuinely has nothing for this window" from
  // "the load failed" — a bad connection must not look like an empty
  // calendar (E6).
  const [loadFailed, setLoadFailed] = useState(false);
  const [missingYears, setMissingYears] = useState<number[]>([]);
  const [users, setUsers] = useState<UserMap>({});
  const [me, setMe] = useState<{ id: string } | null>(null);
  const [iAmAdmin, setIAmAdmin] = useState(false);
  const [loading, setLoading] = useState(true);
  // Only the first load shows skeletons. Later reloads (sign-in changes,
  // initialising a year) keep the calendar on screen; swapping it for
  // placeholders shrank the page and threw people back to the top.
  const hasLoadedRef = useRef(false);
  const signedInIdRef = useRef<string | null | undefined>(undefined);
  const [initializing, setInitializing] = useState(false);
  // Optimistic votes the database hasn't confirmed yet (by option id). A tap on an option that is in
  // here is ignored, and any refetch re-applies these on top of what it read.
  const pendingVotesRef = useRef(new Map<string, PendingVote>());
  // Bumped whenever a vote starts or an rsvp refetch begins; a refetch only applies if it is still the latest.
  const rsvpSeqRef = useRef(0);
  const [pushConfirm, setPushConfirm] = useState<{ toSend: number; recentlySentAt: string | null } | null>(null);
  const [pushBusy, setPushBusy] = useState(false);
  // Dates (YYYY-MM-DD) the admin has locked in via "Confirm this date".
  // Stored as push_sends "game-confirmed" rows (see /api/push/game-confirmed).
  const [confirmedDates, setConfirmedDates] = useState<Set<string>>(() => new Set());
  // Nights that locked while this session was watching and haven't had their flourish yet (AN4).
  const [freshLocks, setFreshLocks] = useState<ReadonlySet<string>>(pendingLockIns);
  // Bumped when the admin locks or cancels here, so an older read can't overwrite it.
  const locksSeqRef = useRef(0);
  const reduceMotion = useReducedMotion();
  // The day a "Cancel this game night" tap opened the confirm sheet for.
  const [cancelSheet, setCancelSheet] = useState<PollOption | null>(null);
  // Checked by default (mirrors the approved mockup): also send "Game's off".
  const [cancelAlert, setCancelAlert] = useState(true);
  const [cancelBusy, setCancelBusy] = useState(false);
  // ?date=YYYY-MM-DD (from a notification tap or a link): show that day's
  // month and scroll to / highlight the day once the calendar has loaded.
  const [focusIso, setFocusIso] = useState<string | null>(null);
  // E10: tapping a day opens this sheet (Yes/Maybe/No picker + who's in/maybe/out
  // + admin confirm/cancel) instead of immediately casting a "yes" vote and
  // instead of needing a hidden long-press to see who's voted.
  const [voteSheet, setVoteSheet] = useState<{ option: PollOption; date: Date } | null>(null);
  // E10: only the next 2-3 months show by default; "Show more months" below
  // the grid reveals the rest of the rolling 6-month window.
  const DEFAULT_VISIBLE_MONTHS = 3;
  const [visibleMonths, setVisibleMonths] = useState(DEFAULT_VISIBLE_MONTHS);

  useEffect(() => {
    const iso = new URLSearchParams(window.location.search).get("date");
    if (!iso || !/^\d{4}-\d{2}-\d{2}$/.test(iso)) return;
    const [y, m] = iso.split("-").map((n) => parseInt(n, 10));
    const id = window.setTimeout(() => {
      setFocusIso(iso);
      setBaseDate((prev) => {
        const end = new Date(prev);
        end.setMonth(end.getMonth() + 6);
        const target = new Date(y, m - 1, 1);
        // Keep the usual window when the date is already in it.
        return target >= prev && target < end ? prev : target;
      });
    }, 0);
    return () => window.clearTimeout(id);
  }, []);

  // Scroll to a linked date (?date=) once, when the calendar first appears.
  // Re-running this on every vote yanked the page back to that date.
  const scrolledToFocusRef = useRef(false);
  useEffect(() => {
    if (!focusIso || loading || !pollsAggregated || scrolledToFocusRef.current) return;
    scrolledToFocusRef.current = true;
    const el = document.getElementById(`day-${focusIso}`);
    el?.scrollIntoView({ behavior: "smooth", block: "center" });
  }, [focusIso, loading, pollsAggregated]);

  // A linked date (?date=) can fall in a month beyond the default 2-3 shown —
  // reveal however many months are needed to keep it visible (never fewer
  // than whatever's already shown, so a manual "show more" tap never collapses).
  // Deferred via setTimeout (same trick the ?date= effect above uses) so the
  // state update isn't synchronous within the effect body itself.
  useEffect(() => {
    if (!focusIso) return;
    const id = window.setTimeout(() => {
      const [y, m] = focusIso.split("-").map((n) => parseInt(n, 10));
      const target = new Date(y, m - 1, 1);
      const diff = (target.getFullYear() - baseDate.getFullYear()) * 12 + (target.getMonth() - baseDate.getMonth());
      if (diff >= 0) setVisibleMonths((v) => Math.max(v, Math.min(6, diff + 1)));
    }, 0);
    return () => window.clearTimeout(id);
  }, [focusIso, baseDate]);

  /** Take a full, successful read of the locked dates, noticing any that are new since the last one. */
  const applyLockedDates = useCallback((rows: { ref: string }[]) => {
    const dates = rows.map((r) => r.ref);
    noteLockedDates(dates);
    setFreshLocks(pendingLockIns());
    setConfirmedDates(new Set(dates));
  }, []);

  const loadData = useCallback(async () => {
    if (!hasLoadedRef.current) setLoading(true);
    setLoadFailed(false);
    const seqAtStart = rsvpSeqRef.current;
    const locksAtStart = locksSeqRef.current;
    try {
      const startYear = baseDate.getFullYear();
      const endMonth = new Date(baseDate);
      endMonth.setMonth(endMonth.getMonth() + 5);
      const endYear = endMonth.getFullYear();

      const requiredYears = Array.from(new Set([startYear, endYear]));
      const requiredIsos = requiredYears.map(y => `${y}-01-01`);

      const { data: pollsData } = await supabase
        .from("polls")
        .select("*")
        .in("weekend_start_date", requiredIsos);

      const foundYears = (pollsData || []).map(p => new Date(p.weekend_start_date).getFullYear());
      const missing = requiredYears.filter(y => !foundYears.includes(y));
      setMissingYears(missing);

      if (!pollsData || pollsData.length === 0) {
        setPollsAggregated(null);
        setLoading(false);
        return;
      }

      const pollIds = pollsData.map(p => p.id);

      const [{ data: optionsData }, { data: rsvpsData }, { data: usersData }, { data: playersData }, { data: confirmedData, error: confirmedError }] = await Promise.all([
        supabase.from("poll_options").select("*").in("poll_id", pollIds).order("game_date"),
        supabase.from("rsvps").select("*").in("poll_id", pollIds),
        supabase.from("user_directory").select("user_id, player_name"),
        fetchPlayerAvatars(supabase),
        // Missing table (migration not applied) just means nothing confirmed.
        supabase.from("push_sends").select("ref").eq("kind", "game-confirmed"),
      ]);
      // A failed read must not count as "nothing is locked": the next good one would look all new.
      if (!confirmedError && locksAtStart === locksSeqRef.current) {
        applyLockedDates((confirmedData ?? []) as { ref: string }[]);
      }

      // A vote tapped while this load was in flight must survive it: keep what's on screen when a newer
      // vote started, and put back any vote that hasn't reached the database yet.
      const votedMeanwhile = rsvpSeqRef.current !== seqAtStart;
      const freshRsvps = overlayPendingVotes((rsvpsData as Rsvp[]) ?? [], pendingVotesRef.current);
      setPollsAggregated((prev) => ({
        ...(pollsData[0] as Poll),
        id: "aggregated",
        options: (optionsData as PollOption[]) ?? [],
        rsvps: votedMeanwhile && prev ? prev.rsvps : freshRsvps,
      }));

      const map: UserMap = {};
      const playerAvatars: Record<string, string | null> = {};
      (playersData ?? []).forEach((p: { name: string; avatar_url: string | null }) => {
        playerAvatars[p.name] = p.avatar_url;
      });

      (usersData ?? []).forEach((u: { user_id: string; player_name: string }) => {
        map[u.user_id] = { player_name: u.player_name, avatar_url: playerAvatars[u.player_name] || null };
      });
      setUsers(map);
    } catch (err) {
      console.error("[polls] load failed:", err);
      setLoadFailed(true);
    } finally {
      hasLoadedRef.current = true;
      setLoading(false);
    }
  }, [supabase, baseDate, applyLockedDates]);

  // Nights lock server-side (the morning check), so an app left open would never hear of it.
  // Coming back to it re-reads the locked dates, and the votes that go with them.
  useEffect(() => {
    const onVisible = async () => {
      const current = pollsRef.current;
      if (document.visibilityState !== "visible" || !current) return;
      const locksAtStart = locksSeqRef.current;
      const seq = ++rsvpSeqRef.current;
      const pollIds = [...new Set(current.options.map((o) => o.poll_id))];
      try {
        const [locks, votes] = await Promise.all([
          supabase.from("push_sends").select("ref").eq("kind", "game-confirmed"),
          supabase.from("rsvps").select("*").in("poll_id", pollIds),
        ]);
        if (votes.data && seq === rsvpSeqRef.current) {
          const rsvps = overlayPendingVotes(votes.data as Rsvp[], pendingVotesRef.current);
          setPollsAggregated((p) => (p ? { ...p, rsvps } : p));
        }
        if (locks.data && locksAtStart === locksSeqRef.current) applyLockedDates(locks.data as { ref: string }[]);
      } catch (err) {
        console.warn("[polls] refresh on return failed:", err);
      }
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => document.removeEventListener("visibilitychange", onVisible);
  }, [supabase, applyLockedDates]);

  useEffect(() => {
    let cancelled = false;
    const init = async () => {
      const user = await getSignedInUser(supabase);
      if (cancelled) return;
      signedInIdRef.current = user?.id ?? null;
      setMe(user ? { id: user.id } : null);

      if (user?.email) {
        const admin = await lookupIsAdmin(supabase, user.email);
        if (!cancelled) setIAmAdmin(admin);
      }

      await loadData();
    };
    init();

    const { data: authListener } = supabase.auth.onAuthStateChange(
      (event, session) => {
        // init() already loaded everything for the starting session;
        // reacting to INITIAL_SESSION as well loaded the whole page twice.
        if (cancelled || event === "INITIAL_SESSION") return;
        // Token refreshes (and Supabase re-announcing the same sign-in when
        // the tab regains focus) don't change who's voting; reloading on
        // them redrew the page mid-vote.
        const nextId = session?.user?.id ?? null;
        if (event === "TOKEN_REFRESHED" || nextId === signedInIdRef.current) return;
        signedInIdRef.current = nextId;
        setMe(nextId ? { id: nextId } : null);
        loadData();
      },
    );

    return () => {
      cancelled = true;
      authListener?.subscription.unsubscribe();
    };
  }, [supabase, loadData]);

  const handleInitialize = async (yearToInit: number) => {
    setInitializing(true);
    try {
      const res = await fetch("/api/polls/initialize-calendar", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ year: yearToInit }),
      });
      if (!res.ok) throw new Error("Failed to initialize");
      toast.success(`Calendar for ${yearToInit} initialized!`);
      await loadData();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Error initializing calendar");
    } finally {
      setInitializing(false);
    }
  };

  /**
   * The actual optimistic-update + write + refetch for one vote — no toast.
   * Returns what happened (so a caller can decide what to tell the player),
   * or null if it failed (an error toast is already shown by the time it
   * returns null). Factored out of `handleVote` so the "Undo" action on its
   * toast can call this directly instead of recursing into `handleVote`
   * itself — a self-referencing closure there confused the React Compiler
   * lint rule into flagging an unrelated `Date.now()` call a few lines up as
   * an "impure render" even though nothing here runs during render.
   */
  const applyVote = async (
    optionId: string,
    intent: VoteIntent,
  ): Promise<{ option: PollOption; toggleOff: boolean; previousResponse: RsvpResponse | null } | null> => {
    // The latest poll data, not this render's copy: an Undo tap arrives from an old render.
    const current = pollsRef.current;
    if (!me || !current) {
      toast.error("You must be logged in to vote.");
      return null;
    }
    // A second tap while this day's request is still running would act on the temporary id.
    if (pendingVotesRef.current.has(optionId)) return null;
    const option = current.options.find(o => o.id === optionId);
    if (!option) return null;
    const myId = me.id;
    const targetPollId = option.poll_id;

    const existing = current.rsvps.find((r) => r.user_id === myId && r.poll_option_id === optionId) ?? null;
    if (existing?.id.startsWith("temp-")) return null;
    const plan = planVoteChange(current.rsvps, myId, optionId, intent);
    if (plan.action === "none") return null;
    const response = plan.next;
    const toggleOff = plan.action === "delete";
    // Captured before the optimistic update below, so an "Undo" tap on the
    // toast can put back exactly what was there before this tap — whether
    // that's a different response, or no vote at all.
    const previousResponse = plan.previous;
    const now = new Date().toISOString();
    const optimistic: Rsvp | null = !response
      ? null
      : existing
        ? { ...existing, response }
        : {
            id: `temp-${Date.now()}`,
            poll_id: targetPollId,
            poll_option_id: optionId,
            user_id: myId,
            response,
            created_at: now,
            updated_at: now,
          };

    pendingVotesRef.current.set(optionId, { userId: myId, rsvp: optimistic });
    rsvpSeqRef.current++; // any refetch already on its way is now out of date
    setPollsAggregated((p) => (p ? { ...p, rsvps: setMyRsvp(p.rsvps, myId, optionId, optimistic) } : p));

    try {
      if (plan.action === "delete" && existing) {
        const { error } = await supabase.from("rsvps").delete().eq("id", existing.id);
        if (error) throw error;
      } else if (plan.action === "update" && existing && response) {
        const { error } = await supabase.from("rsvps").update({ response }).eq("id", existing.id);
        if (error) throw error;
      } else if (response) {
        const { data, error } = await supabase
          .from("rsvps")
          .insert({ poll_id: targetPollId, poll_option_id: optionId, user_id: myId, response })
          .select("id")
          .maybeSingle();
        if (error) throw error;
        // Swap the temporary id for the real one so the next tap on this day updates/deletes the right row.
        if (data?.id && optimistic) {
          const saved: Rsvp = { ...optimistic, id: data.id as string };
          setPollsAggregated((p) => (p ? { ...p, rsvps: setMyRsvp(p.rsvps, myId, optionId, saved) } : p));
        }
      }
    } catch {
      toast.error("Failed to save vote");
      // Undo just this day; other votes still in flight are left alone.
      setPollsAggregated((p) => (p ? { ...p, rsvps: setMyRsvp(p.rsvps, myId, optionId, existing) } : p));
      pendingVotesRef.current.delete(optionId);
      return null;
    }
    pendingVotesRef.current.delete(optionId);

    // Re-fetch RSVPs (others may have voted too). A failure here doesn't mean the vote failed.
    const seq = ++rsvpSeqRef.current;
    try {
      const startYear = baseDate.getFullYear();
      const endMonth = new Date(baseDate);
      endMonth.setMonth(endMonth.getMonth() + 5);
      const requiredYears = Array.from(new Set([startYear, endMonth.getFullYear()]));
      const requiredIsos = requiredYears.map(y => `${y}-01-01`);

      const { data: pollsData } = await supabase.from("polls").select("id").in("weekend_start_date", requiredIsos);
      if (pollsData) {
        const { data: latestRsvps } = await supabase.from("rsvps").select("*").in("poll_id", pollsData.map(p => p.id));
        // Skip if another vote or refetch started meanwhile; it brings its own, newer read.
        if (latestRsvps && seq === rsvpSeqRef.current) {
          setPollsAggregated((p) =>
            p ? { ...p, rsvps: overlayPendingVotes(latestRsvps as Rsvp[], pendingVotesRef.current) } : p,
          );
        }
      }
    } catch (err) {
      console.warn("[polls] rsvp refetch failed:", err);
    }

    return { option, toggleOff, previousResponse };
  };

  // E10: tapping a day opens a Yes/Maybe/No choice instead of silently
  // casting "yes" (see <VoteSheet />) — this is what that choice calls. A
  // visible confirmation plus a real "Undo" window follows the same 5-7s
  // undo-toast pattern already used elsewhere (PaymentClaimControl,
  // LiveGameBoard's showUndoBanner). `silent` is used only by the Undo
  // button itself, so undoing a vote doesn't chain another undo toast.
  const handleVote = async (optionId: string, response: RsvpResponse, opts?: { silent?: boolean }) => {
    const result = await applyVote(optionId, { kind: "tap", response });
    if (!result || opts?.silent) return;
    const { option, toggleOff, previousResponse } = result;

    const dateLabel = formatIsoDateShort(option.game_date);
    const message = toggleOff
      ? `Vote cleared for ${dateLabel}`
      : response === "yes"
        ? `You're in for ${dateLabel}`
        : response === "maybe"
          ? `Marked maybe for ${dateLabel}`
          : `Marked you out for ${dateLabel}`;
    // Undo sets the vote back to exactly what it was before this tap (a different answer, or no
    // vote at all). It is an explicit "set", not another tap, so it can't toggle the wrong way.
    toast.success(message, {
      duration: 6000,
      action: { label: "Undo", onClick: () => { void applyVote(optionId, { kind: "set", response: previousResponse }); } },
    });
  };

  // Admin: lock in a date and notify everyone (yes-voters get "Game on",
  // everyone else "Game on, are you in?"). The server is idempotent per date.
  const handleConfirmDate = async (option: PollOption) => {
    const when = `${formatDateLong(option.game_date)} at ${option.start_time.slice(0, 5)}`;
    if (!window.confirm(`Lock in ${when}?\n\nEveryone with notifications on gets a "Game on" message.`)) return;
    try {
      const res = await fetch("/api/push/game-confirmed", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ optionId: option.id }),
      });
      const json = (await res.json().catch(() => null)) as {
        ok?: boolean;
        error?: string;
        alreadyConfirmed?: boolean;
        yes?: { sent: number };
        others?: { sent: number };
        errors?: string[];
      } | null;
      if (!res.ok || !json?.ok) {
        throw new Error(json?.error ?? `Couldn't confirm (HTTP ${res.status})`);
      }
      locksSeqRef.current++;
      noteLocked(option.game_date);
      setFreshLocks(pendingLockIns());
      setConfirmedDates((prev) => new Set(prev).add(option.game_date));
      if (json.alreadyConfirmed) {
        toast.info("That date was already confirmed.");
        return;
      }
      const sent = (json.yes?.sent ?? 0) + (json.others?.sent ?? 0);
      toast.success(`Game on! ${sent} notification${sent === 1 ? "" : "s"} sent.`);
      if (json.errors && json.errors.length > 0) {
        toast.warning(`Some notifications failed: ${json.errors[0]}`);
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Couldn't confirm that date.");
    }
  };

  // Admin: open the "Cancel this game night" confirm sheet for an already-
  // confirmed day (long-press toast → "Cancel this game night").
  const handleOpenCancelSheet = (option: PollOption) => {
    setCancelAlert(true);
    setCancelSheet(option);
  };

  // Admin: undo the confirmation (push_sends row, and any one-off poll that
  // independently confirmed the same date) and, if opted in, tell everyone
  // the night's off. The server is idempotent: cancelling twice just errors.
  const handleCancelNight = async () => {
    const option = cancelSheet;
    if (!option || cancelBusy) return;
    setCancelBusy(true);
    try {
      const res = await fetch("/api/push/game-cancelled", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ optionId: option.id, notify: cancelAlert }),
      });
      const json = (await res.json().catch(() => null)) as {
        ok?: boolean;
        error?: string;
        notified?: { sent: number };
        errors?: string[];
      } | null;
      if (!res.ok || !json?.ok) {
        throw new Error(json?.error ?? `Couldn't cancel (HTTP ${res.status})`);
      }
      locksSeqRef.current++;
      noteUnlocked(option.game_date);
      setFreshLocks(pendingLockIns());
      setConfirmedDates((prev) => {
        const next = new Set(prev);
        next.delete(option.game_date);
        return next;
      });
      setCancelSheet(null);
      toast.success(
        json.notified
          ? `Game's off. ${json.notified.sent} notification${json.notified.sent === 1 ? "" : "s"} sent.`
          : "Game's off — the night was cancelled.",
      );
      if (json.errors && json.errors.length > 0) {
        toast.warning(`Some notifications failed: ${json.errors[0]}`);
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Couldn't cancel that date.");
    } finally {
      setCancelBusy(false);
    }
  };

  // One tap: hand the poster picture to the phone's share sheet (pick
  // WhatsApp, then the group). Phones only open the share sheet straight from
  // a tap, and making the image takes a few seconds, so the poster is made in
  // the background as soon as an admin opens the page. Where files can't be
  // shared (desktop), save the PNG and copy the caption + link instead.
  const [posterFile, setPosterFile] = useState<File | null>(null);
  const [posterBusy, setPosterBusy] = useState(false);
  // When (and for which tallies/confirmed dates) the poster in `posterFile` was generated.
  const posterMetaRef = useRef<{ at: number; sig: string } | null>(null);
  const posterGenRef = useRef(0);
  const posterLoadingSigRef = useRef<string | null>(null);

  // Changes whenever the poster's content would: yes-counts per date, or a newly locked-in date.
  const posterSig = useMemo(() => {
    if (!pollsAggregated) return "";
    const yes = pollsAggregated.rsvps
      .filter((r) => r.response === "yes")
      .reduce((m, r) => m.set(r.poll_option_id, (m.get(r.poll_option_id) ?? 0) + 1), new Map<string, number>());
    return `${[...yes].map(([id, n]) => `${id}:${n}`).sort().join(",")}|${[...confirmedDates].sort().join(",")}`;
  }, [pollsAggregated, confirmedDates]);

  const loadPoster = useCallback(async (sig: string): Promise<File> => {
    const gen = ++posterGenRef.current;
    const startedAt = Date.now();
    posterLoadingSigRef.current = sig;
    try {
      const res = await fetch(`/api/share/poll-poster?v=${posterVersion(sig)}`);
      if (!res.ok) throw new Error("Couldn't make the poster.");
      // The route draws an empty card (and says so) when it couldn't read the poll.
      if (res.headers.get("x-poster-empty")) throw new Error(POSTER_LOAD_FAILED);
      const blob = await res.blob();
      const file = new File([blob], "poker-night-poll.png", { type: "image/png" });
      if (gen === posterGenRef.current) {
        posterMetaRef.current = { at: startedAt, sig };
        setPosterFile(file);
      }
      return file;
    } finally {
      if (gen === posterGenRef.current) posterLoadingSigRef.current = null;
    }
  }, []);

  // Make the poster in the background once the admin has the page, then again (after a short pause, so
  // a run of taps makes one poster) whenever the vote counts or confirmed dates change.
  const hasPollData = pollsAggregated != null;
  useEffect(() => {
    if (!iAmAdmin || !hasPollData) return;
    if (posterMetaRef.current?.sig === posterSig || posterLoadingSigRef.current === posterSig) return;
    const first = posterMetaRef.current == null;
    const id = window.setTimeout(() => {
      // A tap on the share button may have made a fresh one while we waited.
      if (posterMetaRef.current?.sig === posterSig || posterLoadingSigRef.current === posterSig) return;
      loadPoster(posterSig).catch(() => {});
    }, first ? 0 : POSTER_REGEN_DEBOUNCE_MS);
    return () => window.clearTimeout(id);
  }, [iAmAdmin, hasPollData, posterSig, loadPoster]);

  const saveAndCopy = async (file: File, caption: string) => {
    const href = URL.createObjectURL(file);
    const a = document.createElement("a");
    a.href = href;
    a.download = file.name;
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.setTimeout(() => URL.revokeObjectURL(href), 10_000);
    try {
      await navigator.clipboard.writeText(caption);
      toast.success("Poster saved and link copied — paste both into WhatsApp");
    } catch {
      toast.warning("Poster saved, but couldn't copy the link. Share /games/poll yourself.");
    }
  };

  const shareReminder = async () => {
    if (posterBusy) return;
    const caption = buildWhatsAppReminder(`${window.location.origin}/games/poll`, new Date());

    const meta = posterMetaRef.current;
    const stale = !meta || meta.sig !== posterSig || Date.now() - meta.at > POSTER_MAX_AGE_MS;
    if (!posterFile || stale) {
      // Not ready yet (slow connection), or the numbers have moved on since it was made: make it now.
      // The tap's permission to open the share sheet will have run out, so ask for one more tap.
      setPosterBusy(true);
      try {
        await loadPoster(posterSig);
        toast.success("Poster ready — tap Remind on WhatsApp again");
      } catch (err) {
        toast.error(err instanceof Error ? err.message : "Couldn't make the poster.");
      } finally {
        setPosterBusy(false);
      }
      return;
    }

    const canShareFile = typeof navigator.canShare === "function" && navigator.canShare({ files: [posterFile] });
    if (canShareFile) {
      // No awaits before this call: it must run straight from the tap.
      try {
        await navigator.share({ files: [posterFile], text: caption });
        return;
      } catch (err) {
        if (err instanceof DOMException && err.name === "AbortError") return; // cancelled
        // Some phones refuse a picture plus text together: try the picture
        // alone, with the caption copied for pasting.
        try {
          await navigator.share({ files: [posterFile] });
          await navigator.clipboard.writeText(caption).then(
            () => toast.success("Link copied — paste it under the poster"),
            () => {},
          );
          return;
        } catch (err2) {
          if (err2 instanceof DOMException && err2.name === "AbortError") return;
        }
      }
    }
    await saveAndCopy(posterFile, caption);
  };

  const callVoteReminder = async (payload: { dryRun?: boolean; force?: boolean }) => {
    const res = await fetch("/api/push/vote-reminder", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    const json = await res.json().catch(() => ({}));
    return { res, json };
  };

  const startPushReminder = async () => {
    if (pushBusy) return;
    setPushBusy(true);
    try {
      const { res, json } = await callVoteReminder({ dryRun: true });
      if (!res.ok) throw new Error(json.error ?? "Couldn't check who to remind.");
      if (json.toSend === 0) {
        toast.info("Everyone with the app has already voted.");
        return;
      }
      setPushConfirm({ toSend: json.toSend, recentlySentAt: json.recentlySentAt ?? null });
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Couldn't check who to remind.");
    } finally {
      setPushBusy(false);
    }
  };

  const sendPushReminder = async () => {
    const force = pushConfirm?.recentlySentAt != null;
    setPushConfirm(null);
    setPushBusy(true);
    try {
      const { res, json } = await callVoteReminder({ force });
      if (!res.ok) throw new Error(json.error ?? "Couldn't send the reminder.");
      toast.success(
        `Reminder sent to ${json.sent} device${json.sent === 1 ? "" : "s"}. ${json.skippedVoted} already voted, ${json.noApp} without the app.`,
      );
      if (json.errors?.length) toast.warning(`Some notifications failed: ${json.errors[0]}`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Couldn't send the reminder.");
    } finally {
      setPushBusy(false);
    }
  };

  const handleLockInShown = useCallback((iso: string) => {
    finishLockIn(iso);
    setFreshLocks(pendingLockIns());
  }, []);

  const tallies = useMemo(() => pollsAggregated ? tallyPoll(pollsAggregated) : new Map<string, OptionTally>(), [pollsAggregated]);

  return (
    <motion.main
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      className="flex-1 md:overflow-auto bg-[radial-gradient(circle_at_top,_rgba(57,255,20,0.05)_0%,_rgba(14,17,23,1)_60%)] text-[#FAFAFA] px-4 md:px-6 xl:px-12 py-5"
    >

      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-6 md:mb-8">
        <div className="flex items-center gap-3.5">
          {/* A tiny desk-calendar block: neon binding rings on a glass page. */}
          <div className="relative shrink-0 w-12 h-12 md:w-14 md:h-14 rounded-2xl bg-gradient-to-br from-[#39FF14]/20 via-[#39FF14]/5 to-cyan-400/15 border border-[#39FF14]/30 shadow-[0_0_24px_rgba(57,255,20,0.18)] flex items-center justify-center">
            <span aria-hidden="true" className="absolute -top-1 left-3 w-1 h-2.5 rounded-full bg-[#39FF14] shadow-[0_0_6px_rgba(57,255,20,0.8)]" />
            <span aria-hidden="true" className="absolute -top-1 right-3 w-1 h-2.5 rounded-full bg-[#39FF14] shadow-[0_0_6px_rgba(57,255,20,0.8)]" />
            <CalendarIcon className="text-[#39FF14] drop-shadow-[0_0_6px_rgba(57,255,20,0.6)]" size={24} />
          </div>
          <div className="min-w-0">
            <p className="text-[10px] font-black tracking-[0.3em] uppercase text-cyan-300/80 mb-1">
              Game night planner
            </p>
            <h1 className="text-3xl md:text-4xl font-black tracking-tight uppercase leading-none bg-gradient-to-r from-white via-white to-[#39FF14] bg-clip-text text-transparent">
              Rolling Poll
            </h1>
            <p className="text-white/50 text-sm md:text-base mt-1.5">
              Plan and vote on upcoming games
            </p>
          </div>
        </div>
        {iAmAdmin && pollsAggregated && (
          <div className="self-start md:self-auto flex flex-wrap gap-2">
            <button
              onClick={shareReminder}
              disabled={posterBusy}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-white/5 hover:bg-[#25D366]/10 border border-white/10 hover:border-[#25D366]/40 text-white/70 hover:text-[#25D366] font-bold text-xs uppercase transition-all disabled:opacity-50"
            >
              {posterBusy ? <Loader2 size={13} className="animate-spin" /> : <Send size={13} />}
              {posterBusy ? "Making poster…" : "Remind on WhatsApp"}
            </button>
            <button
              onClick={startPushReminder}
              disabled={pushBusy}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-white/5 hover:bg-[#39FF14]/10 border border-white/10 hover:border-[#39FF14]/40 text-white/70 hover:text-[#39FF14] font-bold text-xs uppercase transition-all disabled:opacity-50"
            >
              <Send size={13} />
              Send push reminder
            </button>
          </div>
        )}
      </div>

      {pushConfirm && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-3" onClick={() => setPushConfirm(null)}>
          <div
            className="relative w-full max-w-sm bg-[#0E1117]/95 backdrop-blur-xl border border-[#39FF14]/20 rounded-2xl p-4 shadow-[0_20px_60px_rgba(0,0,0,0.6),0_0_30px_rgba(57,255,20,0.08)]"
            onClick={(e) => e.stopPropagation()}
            role="dialog"
            aria-label="Confirm push reminder"
          >
            <FoilEdge />
            <p className="flex items-center gap-1.5 text-[10px] font-black tracking-[0.25em] uppercase text-[#39FF14] mb-2">
              <Send size={11} aria-hidden="true" />
              Push reminder
            </p>
            <p className="font-bold mb-1">
              Send a reminder to {pushConfirm.toSend} {pushConfirm.toSend === 1 ? "person" : "people"} who haven&apos;t voted?
            </p>
            {pushConfirm.recentlySentAt && (
              <p className="text-yellow-400/80 text-sm mb-1">
                A reminder already went out in the last 12 hours. Sending again anyway.
              </p>
            )}
            <div className="flex gap-2 mt-3">
              <button
                onClick={() => setPushConfirm(null)}
                className="flex-1 px-3 py-2.5 rounded-lg bg-white/5 border border-white/10 text-white/70 font-bold text-xs uppercase"
              >
                Cancel
              </button>
              <button
                onClick={sendPushReminder}
                className="flex-1 px-3 py-2.5 rounded-lg bg-[#39FF14]/15 hover:bg-[#39FF14]/25 border border-[#39FF14]/40 text-[#39FF14] font-bold text-xs uppercase"
              >
                Send
              </button>
            </div>
          </div>
        </div>
      )}

      {cancelSheet && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-3" onClick={() => !cancelBusy && setCancelSheet(null)}>
          <div
            className="relative w-full max-w-sm bg-[#0E1117]/95 backdrop-blur-xl border border-red-500/25 rounded-2xl p-4 shadow-[0_20px_60px_rgba(0,0,0,0.6),0_0_30px_rgba(239,68,68,0.08)]"
            onClick={(e) => e.stopPropagation()}
            role="dialog"
            aria-label="Cancel this game night"
          >
            <FoilEdge tone="red" />
            <p className="flex items-center gap-1.5 text-[10px] font-black tracking-[0.25em] uppercase text-red-400 mb-2">
              <X size={11} aria-hidden="true" />
              Call it off
            </p>
            <p className="font-bold mb-1">Cancel {formatDateLong(cancelSheet.game_date)}?</p>
            <p className="text-white/50 text-sm mb-3">
              This takes it off the calendar feed and stops tonight&apos;s reminder. RSVPs stay as they are.
            </p>
            <label className="flex items-start gap-2.5 mb-1 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={cancelAlert}
                onChange={(e) => setCancelAlert(e.target.checked)}
                className="w-5 h-5 mt-0.5 rounded border-white/20 bg-black/40 accent-[#39FF14] cursor-pointer shrink-0"
              />
              <span className="text-sm font-semibold text-white/80">
                Also tell everyone — &quot;Game&apos;s off for {formatIsoDateShort(cancelSheet.game_date)}&quot;
              </span>
            </label>
            <div className="flex gap-2 mt-4">
              <button
                onClick={() => setCancelSheet(null)}
                disabled={cancelBusy}
                className="flex-1 px-3 py-2.5 rounded-lg bg-white/5 border border-white/10 text-white/70 font-bold text-xs uppercase disabled:opacity-50"
              >
                Never mind
              </button>
              <button
                onClick={handleCancelNight}
                disabled={cancelBusy}
                className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-lg bg-red-500/15 hover:bg-red-500/25 border border-red-500/40 text-red-400 font-bold text-xs uppercase disabled:opacity-50"
              >
                {cancelBusy && <Loader2 size={13} className="animate-spin" />}
                Cancel the night
              </button>
            </div>
          </div>
        </div>
      )}

      {missingYears.length > 0 && iAmAdmin && (
        <div className="relative mb-8 bg-gradient-to-r from-yellow-500/15 via-yellow-500/5 to-transparent border border-yellow-500/30 rounded-2xl p-5 shadow-[0_0_20px_rgba(234,179,8,0.1)] flex items-center justify-between flex-wrap gap-4">
          <FoilEdge tone="amber" />
          <div>
            <h3 className="text-yellow-400 font-bold tracking-widest uppercase mb-1 flex items-center gap-2">
              <ShieldAlert size={18} />
              Action Required
            </h3>
            <p className="text-yellow-400/70 text-sm font-semibold">
              The calendar for {missingYears.join(" and ")} has not been initialized yet.
            </p>
          </div>
          <div className="flex gap-2">
            {missingYears.map(y => (
              <button
                key={y}
                onClick={() => handleInitialize(y)}
                disabled={initializing}
                className="px-4 py-2 rounded-xl bg-yellow-500/20 hover:bg-yellow-500/30 border border-yellow-500/50 text-yellow-400 font-black uppercase text-xs tracking-widest transition-colors disabled:opacity-50"
              >
                {initializing ? "Wait..." : `Init ${y}`}
              </button>
            ))}
          </div>
        </div>
      )}

      {loadFailed ? (
        <LoadErrorNotice what="the calendar" onRetry={() => void loadData()} className="max-w-2xl mx-auto mt-12" />
      ) : loading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {Array.from({ length: 6 }).map((_, i) => (
            <SkeletonCard key={i} className="h-64" lines={5} />
          ))}
        </div>
      ) : !pollsAggregated ? (
        <div className="relative bg-white/5 backdrop-blur-xl border border-white/10 rounded-2xl p-12 text-center max-w-2xl mx-auto mt-12">
          <FoilEdge />
          <div className="w-20 h-20 mx-auto mb-4 rounded-2xl bg-gradient-to-br from-[#39FF14]/10 to-cyan-400/10 border border-white/10 flex items-center justify-center">
            <CalendarIcon className="text-white/30" size={40} />
          </div>
          <h2 className="text-2xl font-black uppercase mb-2">No Calendar Data</h2>
          <p className="text-white/50 text-base mb-6">
            There are no initialized polls for this 6-month window.
          </p>
        </div>
      ) : (
        <>
          <TopSummaryBanner poll={pollsAggregated} tallies={tallies} users={users} />

          <VoteLegend />

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5 md:gap-6">
            {Array.from({ length: visibleMonths }).map((_, idx) => {
              const mDate = new Date(baseDate);
              mDate.setMonth(mDate.getMonth() + idx);
              return (
                // Opacity-only stagger: no transform, so the ?date= scroll
                // lands on the day's final position.
                <motion.div
                  key={mDate.toISOString()}
                  initial={reduceMotion ? false : { opacity: 0 }}
                  animate={{ opacity: 1 }}
                  transition={{ duration: 0.35, delay: Math.min(idx, 5) * 0.06 }}
                >
                <MonthGrid
                  year={mDate.getFullYear()}
                  month={mDate.getMonth()}
                  poll={pollsAggregated}
                  tallies={tallies}
                  myUserId={me?.id}
                  onOpenDay={(option, date) => setVoteSheet({ option, date })}
                  confirmedDates={confirmedDates}
                  freshLocks={reduceMotion ? NO_DATES : freshLocks}
                  onLockInShown={handleLockInShown}
                  focusIso={focusIso}
                  isCurrentMonth={idx === 0}
                />
                </motion.div>
              );
            })}
          </div>

          <div className="flex justify-center mt-6">
            {visibleMonths < 6 ? (
              <button
                type="button"
                onClick={() => setVisibleMonths(6)}
                className="inline-flex items-center gap-2 min-h-11 px-5 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 hover:border-[#39FF14]/40 text-white/60 hover:text-[#39FF14] font-black uppercase text-xs tracking-widest transition-colors"
              >
                <ChevronDown size={14} aria-hidden="true" />
                Show the next {6 - visibleMonths} months too
              </button>
            ) : (
              DEFAULT_VISIBLE_MONTHS < 6 && (
                <button
                  type="button"
                  onClick={() => setVisibleMonths(DEFAULT_VISIBLE_MONTHS)}
                  className="inline-flex items-center gap-2 min-h-11 px-5 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-white/40 hover:text-white/70 font-black uppercase text-xs tracking-widest transition-colors"
                >
                  <ChevronDown size={14} aria-hidden="true" className="rotate-180" />
                  Show fewer months
                </button>
              )
            )}
          </div>
        </>
      )}

      <VoteSheet
        state={voteSheet ? { ...voteSheet, isConfirmed: confirmedDates.has(voteSheet.option.game_date) } : null}
        tally={voteSheet ? tallies.get(voteSheet.option.id) : undefined}
        myVote={voteSheet && me ? pollsAggregated?.rsvps.find((r) => r.poll_option_id === voteSheet.option.id && r.user_id === me.id)?.response ?? null : null}
        users={users}
        isSignedIn={me !== null}
        isAdmin={iAmAdmin}
        onVote={(response) => {
          if (!voteSheet) return;
          void handleVote(voteSheet.option.id, response);
          setVoteSheet(null);
        }}
        onConfirmDate={() => {
          if (!voteSheet) return;
          void handleConfirmDate(voteSheet.option);
          setVoteSheet(null);
        }}
        onCancelNight={() => {
          if (!voteSheet) return;
          handleOpenCancelSheet(voteSheet.option);
          setVoteSheet(null);
        }}
        onClose={() => setVoteSheet(null)}
      />
    </motion.main>
  );
}

// --- Foil edge: the thin lit strip along a card's top, same family as the
// ticket cards on Home/Games. Static (no animation), so nothing to contain. ---
const FOIL_TONES = {
  green: "via-[#39FF14]/70",
  cyan: "via-cyan-300/60",
  amber: "via-amber-300/70",
  red: "via-red-400/70",
} as const;

function FoilEdge({ tone = "green" }: { tone?: keyof typeof FOIL_TONES }) {
  return (
    <span
      aria-hidden="true"
      className={`pointer-events-none absolute top-0 inset-x-6 h-px bg-gradient-to-r from-transparent ${FOIL_TONES[tone]} to-transparent`}
    />
  );
}

// --- Legend: explains the day-cell colours (E10 — previously undocumented) ---
function VoteLegend() {
  return (
    // Each swatch is a miniature of the real day tile, so the key reads at a glance.
    <div className="mb-6 rounded-2xl bg-white/[0.03] border border-white/10 p-3 md:p-4">
      <div className="grid grid-cols-2 sm:flex sm:flex-wrap items-center gap-x-5 gap-y-2.5 text-xs font-bold text-white/60">
        <span className="inline-flex items-center gap-2">
          <span className="w-5 h-5 rounded-md bg-[#39FF14] border border-[#39FF14] shadow-[0_0_8px_rgba(57,255,20,0.5)] shrink-0" aria-hidden="true" />
          You&apos;re in
        </span>
        <span className="inline-flex items-center gap-2">
          <span className="w-5 h-5 rounded-md bg-yellow-400/15 border border-yellow-400/60 shrink-0" aria-hidden="true" />
          Maybe
        </span>
        <span className="inline-flex items-center gap-2">
          <span className="w-5 h-5 rounded-md bg-red-500/10 border border-red-500/50 bg-[linear-gradient(135deg,transparent_45%,rgba(239,68,68,0.45)_45%,rgba(239,68,68,0.45)_55%,transparent_55%)] shrink-0" aria-hidden="true" />
          You said no
        </span>
        <span className="inline-flex items-center gap-2">
          <span className="w-5 h-5 rounded-md bg-white/[0.06] border border-white/15 shrink-0" aria-hidden="true" />
          No response yet
        </span>
        <span className="inline-flex items-center gap-2">
          <span className="w-5 h-5 rounded-md border border-[#39FF14]/60 bg-[#39FF14]/10 flex items-center justify-center shrink-0" aria-hidden="true">
            <Lock size={10} className="text-[#39FF14]" />
          </span>
          Confirmed
        </span>
        <span className="inline-flex items-center gap-2">
          <span className="w-5 h-5 rounded-md border border-amber-400/40 bg-amber-400/10 flex items-center justify-center shrink-0" aria-hidden="true">
            <Star size={10} className="text-amber-400 fill-amber-400" />
          </span>
          Bank holiday
        </span>
      </div>
      <p className="mt-3 pt-2.5 border-t border-dashed border-white/10 flex items-center gap-1.5 text-xs font-semibold text-white/45">
        <Info size={12} className="text-cyan-300/70 shrink-0" aria-hidden="true" />
        Tap a day to vote and see who&apos;s in. The green number is how many are in.
      </p>
    </div>
  );
}

// --- Vote sheet: tap a day to choose Yes/Maybe/No, see who's voted, and (admin) confirm/cancel the night ---
function VoteSheet({
  state,
  tally,
  myVote,
  users,
  isSignedIn,
  isAdmin,
  onVote,
  onConfirmDate,
  onCancelNight,
  onClose,
}: {
  state: { option: PollOption; date: Date; isConfirmed: boolean } | null;
  tally: OptionTally | undefined;
  myVote: RsvpResponse | null;
  users: UserMap;
  isSignedIn: boolean;
  isAdmin: boolean;
  onVote: (response: RsvpResponse) => void;
  onConfirmDate: () => void;
  onCancelNight: () => void;
  onClose: () => void;
}) {
  if (!state) return null;
  const { option, date, isConfirmed } = state;
  const dateLabel = formatDateLong(option.game_date);
  const isPastDay = date < todayUk();
  const canConfirm = isAdmin && !isConfirmed && !isPastDay;
  const canCancel = isAdmin && isConfirmed;

  const groups: { key: RsvpResponse; label: string; icon: typeof Check; color: string }[] = [
    { key: "yes", label: "In", icon: Check, color: "text-[#39FF14]" },
    { key: "maybe", label: "Maybe", icon: HelpCircle, color: "text-yellow-400" },
    { key: "no", label: "Can't make it", icon: X, color: "text-red-400" },
  ];

  const voteButtons: { value: RsvpResponse; label: string; icon: typeof Check; on: string; idle: string }[] = [
    { value: "yes", label: "Yes", icon: Check, on: "bg-[#39FF14] border-[#39FF14] text-black shadow-[0_0_18px_rgba(57,255,20,0.45)]", idle: "hover:border-[#39FF14]/50 hover:text-[#39FF14]" },
    { value: "maybe", label: "Maybe", icon: HelpCircle, on: "bg-yellow-400/20 border-yellow-400/70 text-yellow-300 shadow-[0_0_14px_rgba(234,179,8,0.25)]", idle: "hover:border-yellow-400/50 hover:text-yellow-300" },
    { value: "no", label: "No", icon: X, on: "bg-red-500/20 border-red-500/70 text-red-400 shadow-[0_0_14px_rgba(239,68,68,0.25)]", idle: "hover:border-red-500/50 hover:text-red-400" },
  ];

  const yesN = tally?.yes ?? 0;
  const maybeN = tally?.maybe ?? 0;
  const noN = tally?.no ?? 0;
  const answered = yesN + maybeN + noN;
  const stubMonth = date.toLocaleDateString("en-GB", { month: "short" }).toUpperCase();
  const stubWeekday = date.toLocaleDateString("en-GB", { weekday: "short" }).toUpperCase();

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/70 p-0 sm:p-3"
      onClick={onClose}
    >
      <div
        className={`relative w-full sm:max-w-sm bg-[#0E1117]/95 backdrop-blur-xl border rounded-t-3xl sm:rounded-3xl p-5 pt-6 pb-[calc(5.5rem+env(safe-area-inset-bottom))] sm:pb-5 max-h-[85vh] overflow-y-auto ${
          isConfirmed
            ? "border-[#39FF14]/35 shadow-[0_-10px_60px_rgba(0,0,0,0.6),0_0_40px_rgba(57,255,20,0.12)]"
            : "border-white/10 shadow-[0_-10px_60px_rgba(0,0,0,0.6)]"
        }`}
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-label={`${dateLabel}, ${option.label}`}
      >
        <FoilEdge tone={option.is_bank_holiday ? "amber" : "green"} />
        {/* Grab handle, phone only (the sheet rises from the bottom there). */}
        <span aria-hidden="true" className="sm:hidden absolute top-2 left-1/2 -translate-x-1/2 w-10 h-1 rounded-full bg-white/20" />

        <div className="flex items-stretch gap-3.5">
          {/* Date stub, torn off the ticket. */}
          <div
            className={`relative shrink-0 w-16 rounded-xl flex flex-col items-center justify-center py-2 border ${
              isConfirmed
                ? "bg-[#39FF14]/10 border-[#39FF14]/40"
                : option.is_bank_holiday
                  ? "bg-amber-400/10 border-amber-400/30"
                  : "bg-white/[0.04] border-white/10"
            }`}
            aria-hidden="true"
          >
            <span className={`text-[9px] font-black tracking-[0.18em] ${isConfirmed ? "text-[#39FF14]" : "text-cyan-300/80"}`}>{stubMonth}</span>
            <span className="text-[26px] leading-none font-black tabular-nums text-white my-0.5">{date.getDate()}</span>
            <span className="text-[9px] font-bold tracking-[0.14em] text-white/40">{stubWeekday}</span>
          </div>
          <div className="min-w-0 flex-1 flex flex-col justify-center">
            <p className="text-lg font-black tracking-tight leading-tight">{dateLabel}</p>
            <p className="text-sm text-white/45 font-semibold mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-1">
              <span className="tabular-nums">{option.start_time.slice(0, 5)}</span>
              {option.is_bank_holiday && (
                <span className="inline-flex items-center gap-1 text-amber-400">
                  <Star size={11} className="fill-amber-400" aria-hidden="true" />
                  Bank holiday weekend
                </span>
              )}
            </p>
            {isConfirmed && (
              <span className="self-start inline-flex items-center gap-1 mt-1.5 px-2 py-0.5 rounded-full text-[10px] font-black tracking-widest uppercase text-black bg-[#39FF14] shadow-[0_0_10px_rgba(57,255,20,0.5)]">
                <Lock size={10} aria-hidden="true" />
                Confirmed
              </span>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="self-start inline-flex h-9 w-9 items-center justify-center rounded-full bg-white/5 border border-white/10 text-white/50 hover:text-white hover:bg-white/10 transition-colors shrink-0"
          >
            <X size={16} aria-hidden="true" />
          </button>
        </div>

        {/* Perforation between the stub header and the body. */}
        <div aria-hidden="true" className="my-4 h-px bg-[repeating-linear-gradient(to_right,rgba(255,255,255,0.18)_0_4px,transparent_4px_8px)]" />

        <div>
          <p className="text-[10px] font-black tracking-[0.25em] uppercase text-white/40 mb-2">Your RSVP</p>
          <div className="grid grid-cols-3 gap-2" role="group" aria-label="Your RSVP">
            {voteButtons.map((b) => {
              const active = myVote === b.value;
              return (
                <button
                  key={b.value}
                  type="button"
                  onClick={() => onVote(b.value)}
                  aria-pressed={active}
                  className={`min-h-16 flex flex-col items-center justify-center gap-1 rounded-xl border text-xs md:text-sm font-black uppercase tracking-widest transition-all active:scale-95 ${
                    active ? b.on : `bg-white/[0.04] border-white/10 text-white/70 hover:bg-white/[0.08] ${b.idle}`
                  }`}
                >
                  <b.icon size={18} strokeWidth={3} aria-hidden="true" />
                  {b.label}
                </button>
              );
            })}
          </div>
          {!isSignedIn && (
            <p className="text-xs text-white/40 mt-2">Sign in to vote.</p>
          )}
        </div>

        {answered > 0 && (
          // Split bar: everyone who's answered, by answer.
          <div className="mt-5" aria-hidden="true">
            <div className="flex h-2 w-full overflow-hidden rounded-full bg-white/5 gap-px">
              {yesN > 0 && <span className="h-full bg-[#39FF14] shadow-[0_0_8px_rgba(57,255,20,0.6)]" style={{ width: `${(yesN / answered) * 100}%` }} />}
              {maybeN > 0 && <span className="h-full bg-yellow-400/80" style={{ width: `${(maybeN / answered) * 100}%` }} />}
              {noN > 0 && <span className="h-full bg-red-500/70" style={{ width: `${(noN / answered) * 100}%` }} />}
            </div>
            <div className="mt-1.5 flex justify-between text-[10px] font-black tracking-widest uppercase tabular-nums">
              <span className="text-[#39FF14]">{yesN} in</span>
              <span className="text-yellow-400/80">{maybeN} maybe</span>
              <span className="text-red-400/80">{noN} out</span>
            </div>
          </div>
        )}

        <div className="mt-4 flex flex-col gap-4 max-h-56 overflow-y-auto pr-1">
          {groups.map((g) => {
            const voters = (tally?.voters[g.key] ?? []).map(
              (uid) => users[uid] || { player_name: "Unknown", avatar_url: null },
            );
            if (voters.length === 0) return null;
            return (
              <div key={g.key}>
                <p className={`text-[10px] font-black tracking-[0.2em] uppercase mb-2 flex items-center gap-1.5 ${g.color}`}>
                  <g.icon size={12} strokeWidth={3} aria-hidden="true" />
                  {g.label} ({voters.length})
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {voters.map((u, i) => (
                    <div
                      key={i}
                      className={`flex items-center gap-2 rounded-full border pl-0.5 pr-3 py-0.5 ${
                        g.key === "yes"
                          ? "bg-[#39FF14]/[0.07] border-[#39FF14]/25"
                          : g.key === "maybe"
                            ? "bg-yellow-400/[0.06] border-yellow-400/20"
                            : "bg-red-500/[0.06] border-red-500/20"
                      }`}
                    >
                      {u.avatar_url ? (
                        /* eslint-disable-next-line @next/next/no-img-element */
                        <img {...optimizedAvatarSrc(u.avatar_url, 36)} alt="" className="w-7 h-7 rounded-full object-cover border border-white/10 bg-white/5" />
                      ) : (
                        <div className="w-7 h-7 rounded-full bg-white/10 flex items-center justify-center border border-white/10">
                          <span className="text-xs font-black text-white/60">{u.player_name.charAt(0).toUpperCase()}</span>
                        </div>
                      )}
                      <span className="text-sm font-bold">{u.player_name}</span>
                    </div>
                  ))}
                </div>
              </div>
            );
          })}
          {answered === 0 && (
            <div className="rounded-xl border border-dashed border-white/15 bg-white/[0.02] px-4 py-5 text-center">
              <Users size={20} className="mx-auto mb-1.5 text-white/25" aria-hidden="true" />
              <p className="text-white/45 text-sm font-semibold">No one&apos;s answered yet</p>
              <p className="text-white/30 text-xs mt-0.5">Be the first to call it.</p>
            </div>
          )}
        </div>

        {canConfirm && (
          <button
            type="button"
            onClick={onConfirmDate}
            className="mt-5 w-full min-h-11 inline-flex items-center justify-center gap-2 px-4 rounded-xl bg-[#39FF14] text-black font-black uppercase text-sm tracking-widest shadow-[0_0_14px_rgba(57,255,20,0.3)] hover:shadow-[0_0_24px_rgba(57,255,20,0.6)] transition-shadow"
          >
            <Lock size={14} aria-hidden="true" />
            Confirm this date
          </button>
        )}
        {canCancel && (
          <button
            type="button"
            onClick={onCancelNight}
            className="mt-5 w-full min-h-11 inline-flex items-center justify-center gap-2 px-4 rounded-xl bg-red-500/15 hover:bg-red-500/25 border border-red-500/40 text-red-400 font-black uppercase text-sm tracking-widest transition-colors"
          >
            Cancel this game night
          </button>
        )}
      </div>
    </div>
  );
}

// --- Top Summary Banner ---
function TopSummaryBanner({ poll, tallies, users }: { poll: PollWithDetails, tallies: Map<string, OptionTally>, users: UserMap }) {
  const leaderInfo = useMemo(() => {
    // We want the most votes out of the upcoming last weekend and first weekend of the month.
    const today = todayUk();
    const bounds = currentOrNextBoundaryPair(today);
    
    // Collect all options that belong to these two boundary weekends
    const boundaryIsos = new Set<string>();
    
    // Last weekend dates
    const lwFriday = new Date(bounds.lastFriday);
    for (let i = 0; i < 3; i++) {
      const d = new Date(lwFriday);
      d.setDate(d.getDate() + i);
      boundaryIsos.add(toIsoDate(d));
    }
    // Also include Monday if it's a bank holiday (will be caught if it exists as an option)
    const lwMon = new Date(lwFriday); lwMon.setDate(lwMon.getDate() + 3);
    boundaryIsos.add(toIsoDate(lwMon));

    // First weekend dates
    const fwFriday = new Date(bounds.firstFridayNext);
    for (let i = 0; i < 3; i++) {
      const d = new Date(fwFriday);
      d.setDate(d.getDate() + i);
      boundaryIsos.add(toIsoDate(d));
    }
    const fwMon = new Date(fwFriday); fwMon.setDate(fwMon.getDate() + 3);
    boundaryIsos.add(toIsoDate(fwMon));

    // Filter viable options
    const viableOptions = poll.options.filter(o => 
      boundaryIsos.has(o.game_date) && o.game_date >= toIsoDate(today)
    );

    if (viableOptions.length === 0) return null;

    // Find the one with most votes
    const leader = [...viableOptions].sort((a, b) => {
      const ta = tallies.get(a.id);
      const tb = tallies.get(b.id);
      const yesA = ta?.yes ?? 0;
      const yesB = tb?.yes ?? 0;
      if (yesB !== yesA) return yesB - yesA;
      return a.game_date.localeCompare(b.game_date);
    })[0];

    const tally = tallies.get(leader.id);
    if (!tally || tally.yes === 0) return null; // No votes at all yet

    return { leader, tally };
  }, [poll, tallies]);

  if (!leaderInfo) return null;

  const leadDate = new Date(leaderInfo.leader.game_date + "T00:00:00");
  const leadVoters = leaderInfo.tally.voters.yes.map((uid) => users[uid] || { player_name: "Unknown", avatar_url: null });
  const shownVoters = leadVoters.slice(0, 5);

  // A "front-runner" ticket: date stub, perforation, then who's in.
  return (
    <div className="relative mb-6 md:mb-8 flex rounded-2xl bg-white/5 backdrop-blur-xl border border-[#39FF14]/30 shadow-[0_0_30px_rgba(57,255,20,0.08)]">
      <FoilEdge />
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 rounded-2xl bg-gradient-to-r from-[#39FF14]/10 via-transparent to-cyan-400/[0.06]" />

      <div className="relative shrink-0 w-[74px] md:w-24 flex flex-col items-center justify-center py-4 rounded-l-2xl bg-[#39FF14]/[0.08]" aria-hidden="true">
        <span className="text-[10px] font-black tracking-[0.2em] text-[#39FF14]">
          {leadDate.toLocaleDateString("en-GB", { month: "short" }).toUpperCase()}
        </span>
        <span className="text-4xl md:text-5xl leading-none font-black tabular-nums text-white my-1 drop-shadow-[0_0_12px_rgba(57,255,20,0.35)]">
          {leadDate.getDate()}
        </span>
        <span className="text-[10px] font-bold tracking-[0.16em] text-white/45">
          {leadDate.toLocaleDateString("en-GB", { weekday: "short" }).toUpperCase()}
        </span>
      </div>
      {/* Perforation with punched notches top and bottom. */}
      <div aria-hidden="true" className="relative w-px shrink-0 bg-[repeating-linear-gradient(to_bottom,rgba(57,255,20,0.35)_0_3px,transparent_3px_7px)]">
        <span className="absolute -top-px left-1/2 -translate-x-1/2 -translate-y-1/2 w-3.5 h-3.5 rounded-full bg-[#0E1117] border border-[#39FF14]/30" />
        <span className="absolute -bottom-px left-1/2 -translate-x-1/2 translate-y-1/2 w-3.5 h-3.5 rounded-full bg-[#0E1117] border border-[#39FF14]/30" />
      </div>

      <div className="relative min-w-0 flex-1 p-4 md:p-5 flex flex-col md:flex-row md:items-center justify-between gap-3 md:gap-4">
        <div className="min-w-0">
          <div className="flex items-center gap-1.5 mb-1.5">
            <Trophy className="text-[#39FF14] drop-shadow-[0_0_6px_rgba(57,255,20,0.6)]" size={14} aria-hidden="true" />
            <span className="text-[10px] font-black tracking-[0.22em] uppercase text-[#39FF14]">
              Upcoming Weekend Leader
            </span>
          </div>
          <p className="text-lg md:text-2xl font-black uppercase tracking-tight text-white leading-tight">
            {formatDateLong(leaderInfo.leader.game_date)}
          </p>
          <div className="mt-2 flex items-center gap-2 min-w-0">
            <div className="flex -space-x-2 shrink-0" aria-hidden="true">
              {shownVoters.map((u, i) =>
                u.avatar_url ? (
                  /* eslint-disable-next-line @next/next/no-img-element */
                  <img key={i} {...optimizedAvatarSrc(u.avatar_url, 28)} alt="" className="w-6 h-6 rounded-full object-cover border-2 border-[#0E1117] bg-white/10" />
                ) : (
                  <span key={i} className="w-6 h-6 rounded-full border-2 border-[#0E1117] bg-white/15 flex items-center justify-center text-[9px] font-black text-white/70">
                    {u.player_name.charAt(0).toUpperCase()}
                  </span>
                ),
              )}
            </div>
            <p className="text-xs md:text-sm font-semibold text-white/60 truncate">
              {leaderInfo.leader.label} · <span className="text-[#39FF14] font-black">{leaderInfo.tally.yes} in</span> ({leadVoters.map((u) => u.player_name).join(", ")})
            </p>
          </div>
        </div>

        <Link
          href={`/games/poll?date=${leaderInfo.leader.game_date}`}
          className="self-start md:self-auto shrink-0 inline-flex items-center justify-center min-h-10 px-5 rounded-xl bg-[#39FF14] text-black font-black uppercase text-sm tracking-widest shadow-[0_0_14px_rgba(57,255,20,0.3)] hover:shadow-[0_0_24px_rgba(57,255,20,0.6)] transition-shadow"
        >
          RSVP
        </Link>
      </div>
    </div>
  );
}

// --- Day Cell ---

/**
 * Colour classes for one day cell, keyed only on vote state (never on
 * bank-holiday — that's shown separately via a small star icon so the
 * legend's 4 colours keep one meaning each, matching <VoteLegend />).
 */
function dayCellColorClasses(option: PollOption | undefined, myVote: RsvpResponse | null | undefined, isPast: boolean): string {
  // Perf: up to ~190 of these render at once, so the ordinary branches are flat
  // colours and borders only — no blur, no shadow. Glow is kept to "you're in"
  // (one per vote you've cast) and hover, which only touches one cell at a time.
  if (!option) return "border-transparent text-white/25 font-medium cursor-default";
  if (isPast) {
    if (myVote === "yes") return "border-white/20 bg-white/10 text-white/70 cursor-pointer";
    if (myVote === "maybe") return "border-yellow-500/20 bg-yellow-500/[0.04] text-yellow-500/45 cursor-pointer";
    if (myVote === "no") return "border-red-500/15 bg-red-500/[0.04] text-red-500/45 cursor-pointer";
    return "border-white/[0.06] bg-black/25 text-white/25 cursor-pointer";
  }
  if (myVote === "yes") return "border-[#39FF14] bg-[#39FF14] text-black font-black shadow-[0_0_12px_rgba(57,255,20,0.45)] hover:bg-[#5bff3f] cursor-pointer";
  if (myVote === "maybe") return "border-yellow-400/70 bg-yellow-400/15 text-yellow-200 font-bold hover:border-yellow-300 hover:bg-yellow-400/25 cursor-pointer";
  // Diagonal stroke so "no" doesn't rely on red alone.
  if (myVote === "no") return "border-red-500/50 bg-red-500/10 bg-[linear-gradient(135deg,transparent_47%,rgba(239,68,68,0.3)_47%,rgba(239,68,68,0.3)_53%,transparent_53%)] text-red-300/80 hover:border-red-500/80 cursor-pointer";
  return "border-white/15 bg-white/[0.06] text-white/80 font-bold hover:border-[#39FF14]/50 hover:bg-[#39FF14]/[0.08] hover:text-white cursor-pointer";
}

/** "Friday, 18 December 2026, you're in" — full date plus vote state, for screen readers. */
function dayAriaLabel(date: Date, option: PollOption | undefined, myVote: RsvpResponse | null | undefined, isConfirmed: boolean): string {
  const full = date.toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long", year: "numeric" });
  if (!option) return `${full}, no game planned`;
  const voteText =
    myVote === "yes" ? "you're in" :
    myVote === "maybe" ? "you said maybe" :
    myVote === "no" ? "you said no" :
    "no response yet";
  const bits = [full, voteText];
  if (isConfirmed) bits.push("confirmed");
  if (option.is_bank_holiday) bits.push("bank holiday weekend");
  return bits.join(", ");
}

function DayCell({
  date, iso, option, tally, myVote, isConfirmed, onOpen, isFocused, justLocked, onLockInShown,
}: {
  date: Date;
  iso: string;
  option: PollOption | undefined;
  tally: OptionTally | null | undefined;
  myVote: RsvpResponse | null | undefined;
  isConfirmed: boolean;
  onOpen: (option: PollOption) => void;
  isFocused?: boolean;
  justLocked: boolean;
  onLockInShown: (iso: string) => void;
}) {
  const today = todayUk();
  const isPast = date < today;
  const isToday = iso === toIsoDate(today);
  const btnClass = dayCellColorClasses(option, myVote, isPast);
  const lockingIn = justLocked && isConfirmed && !isPast && !!option;
  const iAmIn = myVote === "yes" && !isPast;
  // Extra chrome is only for the rare cells (a locked night, today); every
  // other day stays at the flat look from dayCellColorClasses.
  const lockedLook = isConfirmed && !!option && !isFocused;

  return (
    <button
      id={`day-${iso}`}
      aria-current={isFocused ? "date" : undefined}
      aria-label={dayAriaLabel(date, option, myVote, isConfirmed)}
      className={
        "aspect-square min-h-11 rounded-lg flex flex-col items-center justify-center relative transition-colors border text-sm tabular-nums select-none touch-manipulation scroll-mt-24 " +
        btnClass +
        (lockedLook
          ? isPast
            ? " ring-1 ring-[#39FF14]/30"
            : " ring-2 ring-[#39FF14]/80 ring-offset-1 ring-offset-[#0E1117] shadow-[0_0_14px_rgba(57,255,20,0.45)]"
          : "") +
        (isToday && !isFocused && !lockedLook ? " ring-1 ring-cyan-300/60" : "") +
        (isFocused ? " ring-2 ring-cyan-300 ring-offset-2 ring-offset-[#0E1117] shadow-[0_0_20px_rgba(103,232,249,0.5)]" : "") +
        (lockingIn ? " z-20" : "") // the sparks and "Game on" spill over neighbouring days
      }
      onClick={() => option && onOpen(option)}
      disabled={!option}
      style={{ WebkitTouchCallout: "none" }}
    >
      <span aria-hidden="true" className={tally && tally.yes > 0 ? "-mt-2" : undefined}>{date.getDate()}</span>
      {isToday && (
        <span
          aria-hidden="true"
          className={`absolute top-1 left-1/2 -translate-x-1/2 w-1 h-1 rounded-full ${iAmIn ? "bg-black/60" : "bg-cyan-300 shadow-[0_0_4px_rgba(103,232,249,0.9)]"}`}
        />
      )}
      {option?.is_bank_holiday && (
        <Star
          size={9}
          aria-hidden="true"
          className={`absolute top-1 left-1 ${iAmIn ? "text-black/55 fill-black/55" : isPast ? "text-amber-400/50 fill-amber-400/50" : "text-amber-400 fill-amber-400"}`}
        />
      )}
      {isConfirmed && option && !lockingIn && (
        <span
          aria-hidden="true"
          className={`absolute top-0.5 right-0.5 flex items-center justify-center w-3.5 h-3.5 rounded-full ${
            iAmIn ? "bg-black/75" : isPast ? "bg-[#39FF14]/20" : "bg-[#39FF14]"
          }`}
        >
          <Lock size={8} strokeWidth={3} className={iAmIn ? "text-[#39FF14]" : isPast ? "text-[#39FF14]/70" : "text-black"} />
        </span>
      )}
      {tally && tally.yes > 0 && (
        <span
          aria-hidden="true"
          className={`absolute bottom-1 left-1/2 -translate-x-1/2 min-w-4 px-1 rounded-full text-[10px] leading-[14px] font-black text-center ${
            iAmIn
              ? "bg-black/20 text-black/75"
              : isPast
                ? "text-[#39FF14]/40"
                : "bg-[#39FF14]/15 text-[#39FF14]"
          }`}
        >
          {tally.yes}
        </span>
      )}
      {lockingIn && <LockInFlourish onDone={() => onLockInShown(iso)} />}
    </button>
  );
}

// --- Month Grid ---
const MONTH_SUITS = [
  { glyph: "♠", className: "text-[#39FF14]" },
  { glyph: "♥", className: "text-rose-400" },
  { glyph: "♣", className: "text-cyan-300" },
  { glyph: "♦", className: "text-amber-300" },
];

function MonthGrid({ year, month, poll, tallies, myUserId, onOpenDay, confirmedDates, freshLocks, onLockInShown, focusIso, isCurrentMonth = false }: { year: number, month: number, poll: PollWithDetails, tallies: Map<string, OptionTally>, myUserId?: string, onOpenDay: (option: PollOption, date: Date) => void, confirmedDates: Set<string>, freshLocks: ReadonlySet<string>, onLockInShown: (iso: string) => void, focusIso?: string | null, isCurrentMonth?: boolean }) {
  const monthName = new Date(year, month, 1).toLocaleDateString("en-GB", { month: "long" });
  const suit = MONTH_SUITS[month % MONTH_SUITS.length];

  // Header numbers: game nights on offer this month, and how many you're in for.
  const { nights, myIns, locked } = useMemo(() => {
    const prefix = `${year}-${String(month + 1).padStart(2, "0")}-`;
    const ids = new Set<string>();
    let lockedCount = 0;
    for (const o of poll.options) {
      if (!o.game_date.startsWith(prefix)) continue;
      ids.add(o.id);
      if (confirmedDates.has(o.game_date)) lockedCount++;
    }
    const mine = myUserId
      ? poll.rsvps.filter((r) => r.user_id === myUserId && r.response === "yes" && ids.has(r.poll_option_id)).length
      : 0;
    return { nights: ids.size, myIns: mine, locked: lockedCount };
  }, [year, month, poll, myUserId, confirmedDates]);
  
  // Build calendar days
  const days = useMemo(() => {
    const start = new Date(year, month, 1);
    const end = new Date(year, month + 1, 0);
    
    // Pad start (0=Sun, 1=Mon)
    let startOffset = start.getDay() - 1;
    if (startOffset === -1) startOffset = 6; // Sunday is 6th index in Mon-first week
    
    const paddedDays: (Date | null)[] = Array(startOffset).fill(null);
    for (let d = new Date(start); d <= end; d.setDate(d.getDate() + 1)) {
      paddedDays.push(new Date(d));
    }
    return paddedDays;
  }, [year, month]);

  return (
    // One per month (3-6 on screen), so this card can carry the blur and glow
    // the ~190 day cells inside it deliberately don't. No overflow-hidden: the
    // lock-in flourish has to spill past the grid's edge.
    <div
      className={`relative h-full rounded-3xl bg-white/[0.04] backdrop-blur-xl border p-4 md:p-5 ${
        isCurrentMonth
          ? "border-[#39FF14]/25 shadow-[0_0_30px_rgba(57,255,20,0.07)]"
          : "border-white/10 shadow-[0_10px_30px_rgba(0,0,0,0.25)]"
      }`}
    >
      <FoilEdge tone={isCurrentMonth ? "green" : "cyan"} />

      <div className="flex items-start justify-between gap-3 mb-4">
        <div className="flex items-center gap-2.5 min-w-0">
          <span
            aria-hidden="true"
            className={`shrink-0 w-9 h-11 rounded-md bg-[#0E1117] border border-white/15 flex flex-col items-center justify-center leading-none shadow-[inset_0_1px_0_rgba(255,255,255,0.08)] ${suit.className}`}
          >
            <span className="text-[9px] font-black text-white/70">{String(month + 1).padStart(2, "0")}</span>
            <span className="text-lg">{suit.glyph}</span>
          </span>
          <div className="min-w-0">
            <h3 className="text-xl font-black uppercase tracking-[0.12em] leading-none bg-gradient-to-r from-[#39FF14] to-cyan-300 bg-clip-text text-transparent">
              {monthName}
            </h3>
            <p className="mt-1 text-[10px] font-black tracking-[0.25em] text-white/35 tabular-nums">
              {year}
              {isCurrentMonth && <span className="ml-2 text-cyan-300/80">· THIS MONTH</span>}
            </p>
          </div>
        </div>
        <div className="shrink-0 flex flex-col items-end gap-1 text-[10px] font-black uppercase tracking-widest tabular-nums">
          <span className="text-white/45">{nights} {nights === 1 ? "night" : "nights"}</span>
          {myIns > 0 && (
            <span className="px-1.5 py-0.5 rounded-full bg-[#39FF14]/10 border border-[#39FF14]/30 text-[#39FF14]">
              You&apos;re in {myIns}
            </span>
          )}
          {locked > 0 && (
            <span className="inline-flex items-center gap-1 text-[#39FF14]/80">
              <Lock size={9} strokeWidth={3} aria-hidden="true" />
              {locked} locked
            </span>
          )}
        </div>
      </div>

      <div className="grid grid-cols-7 gap-1 text-center mb-2 pb-2 border-b border-dashed border-white/10">
        {["M", "T", "W", "T", "F", "S", "S"].map((d, i) => (
          <div
            key={i}
            className={`text-[10px] font-black uppercase tracking-widest ${i >= 4 ? "text-cyan-300/80" : "text-white/35"}`}
          >
            {d}
          </div>
        ))}
      </div>
      <div className="grid grid-cols-7 gap-1">
        {days.map((date, i) => {
          if (!date) return <div key={`empty-${i}`} className="aspect-square" />;
          
          const iso = toIsoDate(date);
          const option = poll.options.find(o => o.game_date === iso);
          const tally = option ? tallies.get(option.id) : null;
          const myVote = (myUserId && option) ? poll.rsvps.find(r => r.poll_option_id === option.id && r.user_id === myUserId)?.response : null;
          return (
            <DayCell
              key={iso}
              date={date}
              iso={iso}
              option={option}
              tally={tally}
              myVote={myVote}
              isConfirmed={confirmedDates.has(iso)}
              onOpen={(opt) => onOpenDay(opt, date)}
              isFocused={focusIso === iso}
              justLocked={freshLocks.has(iso)}
              onLockInShown={onLockInShown}
            />
          );
        })}
      </div>
    </div>
  );
}

// --- Utils ---

// todayUk() (UK-anchored "today", E6) now lives in src/lib/format.ts, shared
// with use-next-game.ts and PollLoginPrompt.tsx instead of duplicated here.

function formatDateLong(iso: string): string {
  return new Date(iso + "T00:00:00").toLocaleDateString("en-GB", {
    weekday: "long", day: "numeric", month: "long", year: "numeric",
  });
}

/**
 * "2026-12-05" -> "Sat 5 Dec". Same format as src/lib/push-sends.ts's
 * formatIsoDateShort (used in the "Game's off" push copy), kept as a local
 * copy because that module is server-only and isn't imported into this
 * client component (todayUk(), by contrast, is isomorphic and now lives in
 * src/lib/format.ts — see the import above).
 */
function formatIsoDateShort(iso: string): string {
  const [y, m, d] = iso.split("-").map((n) => parseInt(n, 10));
  return new Date(Date.UTC(y, m - 1, d)).toLocaleDateString("en-GB", {
    weekday: "short",
    day: "numeric",
    month: "short",
    timeZone: "UTC",
  });
}

// Reads back the local Y/M/D of whatever Date it's given — correct here only
// because every caller already anchors its Date to the intended calendar day
// (todayUk() for "today", or a local Y/M/D construction for calendar-grid
// steps) before this runs, same convention as src/lib/bank-holidays.ts's
// toIsoDate.
function toIsoDate(d: Date): string {
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  const dd = String(d.getDate()).padStart(2, "0");
  return `${yyyy}-${mm}-${dd}`;
}
