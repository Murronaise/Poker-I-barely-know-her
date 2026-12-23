"use client";

import { SkeletonCard } from "@/components/Skeleton";
import LoadErrorNotice from "@/components/LoadErrorNotice";
import { askToConfirm } from "@/components/ConfirmDialog";

import { getSignedInUser } from "@/lib/supabase/current-user";
import { useState, useEffect, useMemo, useCallback, useRef } from "react";
import { useRouter } from "next/navigation";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import {
  Calendar as CalendarIcon, Lock, ShieldAlert, Send, Loader2,
  X, Star, ChevronDown, Info,
} from "lucide-react";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";
import { lookupIsAdmin } from "@/lib/auth";
import { Poll, PollOption, Rsvp, PollWithDetails, RsvpResponse, OptionTally, tallyPoll, overlayPendingVotes, planVoteChange, type PendingVote, type VoteIntent } from "@/lib/polls";
import { toast } from "sonner";
import { fetchPlayerAvatars } from "@/lib/player-avatars";
import { buildWhatsAppReminder } from "@/lib/poll-reminder";
import { hostsWillBeTold } from "@/lib/drop-out-words";
import { voteSavedMessage } from "@/lib/rsvp-client";
import { posterVersion } from "@/lib/poster-version";
import { formatIsoDateShort, nightStarts, todayUk, todayUkIso } from "@/lib/format";
import { finishLockIn, noteLocked, noteLockedDates, noteUnlocked, pendingLockIns } from "./lock-in-memory";
import {
  clearSignedOutVote,
  describeSignedOutVote,
  readSignedOutVote,
  saveSignedOutVote,
  signedOutVotePath,
  type SignedOutVote,
} from "@/lib/signed-out-vote";
import { VoteSheet } from "./VoteSheet";
import { MonthGrid } from "./PollCalendarGrid";
import { NextNights } from "./NextNights";
import { nightsTogether, stillToAnswer } from "./answers";
import { AnswersSheet } from "./AnswersSheet";
import { useDropOuts } from "./use-drop-outs";
import { useHostAnswers, type SavedAnswers } from "./use-host-answers";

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

type UserMap = Record<string, { player_name: string; avatar_url: string | null; is_host?: boolean }>;

const NO_DATES: ReadonlySet<string> = new Set();
const NO_VOTES: Rsvp[] = [];

export default function PollsCalendarClient({ quorum }: { quorum: number }) {
  const supabase = createSupabaseBrowserClient();
  const router = useRouter();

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
  // The years the calendar on screen was last successfully loaded for.
  const loadedYearsRef = useRef<number[]>([]);
  const [missingYears, setMissingYears] = useState<number[]>([]);
  const [users, setUsers] = useState<UserMap>({});
  const usersRef = useRef<UserMap>({});
  useEffect(() => {
    usersRef.current = users;
  }, [users]);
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
  // Hosts: the weekend they're adding other people's answers for (5.10).
  const [answerNights, setAnswerNights] = useState<PollOption[] | null>(null);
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
    // A host's alert that someone's pulled out (&open=1) goes straight to who's in.
    const option = pollsAggregated.options.find((o) => o.game_date === focusIso);
    if (option && new URLSearchParams(window.location.search).get("open") === "1") {
      window.setTimeout(() => setVoteSheet({ option, date: new Date(focusIso + "T00:00:00") }), 0);
    }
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

  /** Everyone with a login, by user id. Whatever can't be read is left out. */
  const readUsers = useCallback(async (): Promise<UserMap> => {
    const [{ data: logins }, { data: players }] = await Promise.all([
      supabase.from("user_directory").select("user_id, player_name, is_admin"),
      fetchPlayerAvatars(supabase),
    ]);
    const photos = new Map((players ?? []).map((p: { name: string; avatar_url: string | null }) => [p.name, p.avatar_url]));
    return Object.fromEntries(
      (logins ?? []).map((u: { user_id: string; player_name: string; is_admin: boolean }) => [
        u.user_id,
        { player_name: u.player_name, avatar_url: photos.get(u.player_name) || null, is_host: u.is_admin },
      ]),
    );
  }, [supabase]);

  /**
   * Reads everyone's votes again. A newer read or vote that starts meanwhile wins. If this
   * fails, what's on screen stays: it never means a vote didn't save.
   */
  const rereadVotes = useCallback(async () => {
    const current = pollsRef.current;
    if (!current) return;
    const seq = ++rsvpSeqRef.current;
    const pollIds = [...new Set(current.options.map((o) => o.poll_id))];
    try {
      const { data } = await supabase.from("rsvps").select("*").in("poll_id", pollIds);
      if (!data || seq !== rsvpSeqRef.current) return;
      const rsvps = overlayPendingVotes(data as Rsvp[], pendingVotesRef.current);
      setPollsAggregated((p) => (p ? { ...p, rsvps } : p));
      // Someone who's joined, or been answered for, since the names were read.
      if (rsvps.some((r) => !usersRef.current[r.user_id])) {
        const fresh = await readUsers();
        setUsers((now) => ({ ...fresh, ...now }));
      }
    } catch (err) {
      console.warn("[polls] rsvp refetch failed:", err);
    }
  }, [supabase, readUsers]);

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

      // supabase-js returns errors rather than throwing: a failed read must not
      // look like an uninitialised year or an empty calendar.
      const { data: pollsData, error: pollsError } = await supabase
        .from("polls")
        .select("*")
        .in("weekend_start_date", requiredIsos);
      if (pollsError) throw pollsError;

      const foundYears = (pollsData || []).map(p => new Date(p.weekend_start_date).getFullYear());
      const missing = requiredYears.filter(y => !foundYears.includes(y));
      setMissingYears(missing);

      if (!pollsData || pollsData.length === 0) {
        loadedYearsRef.current = requiredYears;
        setPollsAggregated(null);
        setLoading(false);
        return;
      }

      const pollIds = pollsData.map(p => p.id);

      const [{ data: optionsData, error: optionsError }, { data: rsvpsData, error: rsvpsError }, everyone, { data: confirmedData, error: confirmedError }] = await Promise.all([
        supabase.from("poll_options").select("*").in("poll_id", pollIds).order("game_date"),
        supabase.from("rsvps").select("*").in("poll_id", pollIds),
        readUsers(),
        // Missing table (migration not applied) just means nothing confirmed.
        supabase.from("push_sends").select("ref").eq("kind", "game-confirmed"),
      ]);
      if (optionsError) throw optionsError;
      if (rsvpsError) throw rsvpsError;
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

      setUsers((now) => ({ ...now, ...everyone }));
      loadedYearsRef.current = requiredYears;
    } catch (err) {
      console.error("[polls] load failed:", err);
      // Keep what's on screen if it already covers this window.
      const startYear = baseDate.getFullYear();
      const endYear = new Date(startYear, baseDate.getMonth() + 5, 1).getFullYear();
      const covered = [startYear, endYear].every((y) => loadedYearsRef.current.includes(y));
      if (pollsRef.current && covered) toast.error("Couldn't refresh the calendar");
      else setLoadFailed(true);
    } finally {
      hasLoadedRef.current = true;
      setLoading(false);
    }
  }, [supabase, baseDate, applyLockedDates, readUsers]);

  // Nights lock server-side (the morning check), so an app left open would never hear of it.
  // Coming back to it re-reads the locked dates, and the votes that go with them.
  useEffect(() => {
    const onVisible = async () => {
      if (document.visibilityState !== "visible" || !pollsRef.current) return;
      const locksAtStart = locksSeqRef.current;
      void rereadVotes();
      try {
        const locks = await supabase.from("push_sends").select("ref").eq("kind", "game-confirmed");
        if (locks.data && locksAtStart === locksSeqRef.current) applyLockedDates(locks.data as { ref: string }[]);
      } catch (err) {
        console.warn("[polls] refresh on return failed:", err);
      }
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => document.removeEventListener("visibilitychange", onVisible);
  }, [supabase, applyLockedDates, rereadVotes]);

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
      toast.error("Log in to vote.");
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
        ? { ...existing, response, added_by: null }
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

    // Others may have voted too.
    await rereadVotes();
    return { option, toggleOff, previousResponse };
  };

  /** Say what was saved, with a real Undo. Shared by a tap and by a vote cast after logging in. */
  const announceVote = (
    response: RsvpResponse,
    applied: { option: PollOption; toggleOff: boolean; previousResponse: RsvpResponse | null },
  ) => {
    const { option, toggleOff, previousResponse } = applied;
    const message = voteSavedMessage(toggleOff ? null : response, option.game_date);
    // They've agreed with what a host put, so there's nothing to undo.
    if (!toggleOff && previousResponse === response) {
      toast.success(message);
      return;
    }
    const pulledOut = previousResponse === "yes" && confirmedDates.has(option.game_date) && new Date() < nightStarts(option.game_date, option.start_time);
    const otherHosts = Object.entries(users).filter(([id, u]) => u.is_host && id !== me?.id).map(([, u]) => u.player_name);
    // Undo sets the vote back to exactly what it was before this tap (a different answer, or no
    // vote at all). It is an explicit "set", not another tap, so it can't toggle the wrong way.
    toast.success(message, {
      description: pulledOut ? hostsWillBeTold(otherHosts) : null,
      duration: 6000,
      action: { label: "Undo", onClick: () => { void applyVote(option.id, { kind: "set", response: previousResponse }); } },
    });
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
    announceVote(response, result);
  };

  /** Signed out: keep the answer on this device and go and log in, so the tap isn't lost. */
  const logInToVote = (option: PollOption, response: RsvpResponse) => {
    const vote = { optionId: option.id, date: option.game_date, response };
    saveSignedOutVote(vote);
    router.push(`/login?next=${encodeURIComponent(signedOutVotePath(vote))}`);
  };

  /** Back from logging in: cast the answer they tapped before. */
  const castSavedVote = async (vote: SignedOutVote) => {
    const current = pollsRef.current;
    const option =
      current?.options.find((o) => o.id === vote.optionId) ?? current?.options.find((o) => o.game_date === vote.date);
    if (!current || !option) {
      toast.error("That night isn't in the calendar any more, so your answer wasn't saved.");
      return;
    }
    const mine = current.rsvps.find((r) => r.user_id === me?.id && r.poll_option_id === option.id);
    if (mine?.response === vote.response && !mine.added_by) {
      toast.success(`You were already a ${describeSignedOutVote(vote)}`);
      return;
    }
    const applied = await applyVote(option.id, { kind: "set", response: vote.response });
    if (applied) announceVote(vote.response, applied);
    // It didn't save (applyVote has said so): open the night again so it's one tap to retry.
    else setVoteSheet({ option, date: new Date(option.game_date + "T00:00:00") });
  };
  const castSavedVoteRef = useRef(castSavedVote);
  useEffect(() => {
    castSavedVoteRef.current = castSavedVote;
  });

  // Runs once the calendar and the player are both here, and only if this page was opened for that
  // same night, which is where the log-in page sends them. A link on its own can never cast a vote.
  const savedVoteCheckedRef = useRef(false);
  useEffect(() => {
    if (!me || loading || !pollsAggregated || savedVoteCheckedRef.current) return;
    const id = window.setTimeout(() => {
      savedVoteCheckedRef.current = true;
      const vote = readSignedOutVote();
      if (!vote || new URLSearchParams(window.location.search).get("date") !== vote.date) return;
      clearSignedOutVote(); // before casting, so it can never be cast twice
      void castSavedVoteRef.current(vote);
    }, 0);
    return () => window.clearTimeout(id);
  }, [me, loading, pollsAggregated]);

  // Fetch the log-in page while they're choosing, so it opens at once.
  useEffect(() => {
    if (voteSheet && !me) router.prefetch("/login");
  }, [voteSheet, me, router]);

  // Admin: lock in a date and notify everyone (yes-voters get "Game on",
  // everyone else "Game on, are you in?"). The server is idempotent per date.
  const handleConfirmDate = async (option: PollOption) => {
    const sure = await askToConfirm({
      title: "Lock this night in?",
      body: `${formatDateLong(option.game_date)} at ${option.start_time.slice(0, 5)}. Everyone with alerts on gets a “Game on” message.`,
      confirmLabel: "Lock it in",
    });
    if (!sure) return;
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
  // a run of taps makes one poster) whenever the vote counts or confirmed dates change. It waits while
  // they're adding people's answers, or it would be made again after nearly every one.
  const hasPollData = pollsAggregated != null;
  const addingAnswers = answerNights !== null;
  useEffect(() => {
    if (!iAmAdmin || !hasPollData || addingAnswers) return;
    if (posterMetaRef.current?.sig === posterSig || posterLoadingSigRef.current === posterSig) return;
    const first = posterMetaRef.current == null;
    const id = window.setTimeout(() => {
      // A tap on the share button may have made a fresh one while we waited.
      if (posterMetaRef.current?.sig === posterSig || posterLoadingSigRef.current === posterSig) return;
      loadPoster(posterSig).catch(() => {});
    }, first ? 0 : POSTER_REGEN_DEBOUNCE_MS);
    return () => window.clearTimeout(id);
  }, [iAmAdmin, hasPollData, addingAnswers, posterSig, loadPoster]);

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

  /** Put answers a host has just saved for someone straight into the calendar. */
  const takeSavedAnswers = useCallback((saved: SavedAnswers) => {
    rsvpSeqRef.current++; // any refetch already on its way is now out of date
    setPollsAggregated((p) => p && {
      ...p,
      rsvps: [...p.rsvps.filter((r) => r.user_id !== saved.userId || !saved.optionIds.includes(r.poll_option_id)), ...saved.rsvps],
    });
    setUsers((all) => ({ [saved.userId]: { player_name: saved.playerName, avatar_url: saved.photo }, ...all }));
  }, []);
  const hostId = iAmAdmin && me ? me.id : null;
  const answers = useHostAnswers({ hostId, rsvps: pollsAggregated?.rsvps ?? NO_VOTES, onSaved: takeSavedAnswers, reread: rereadVotes });
  const openAnswers = (option: PollOption) => {
    setVoteSheet(null);
    setAnswerNights(nightsTogether(pollsRef.current?.options ?? [option], option.game_date, todayUkIso()));
    // Someone may have voted, or joined, since the page opened.
    void rereadVotes();
    void answers.load();
  };

  const tallies = useMemo(() => pollsAggregated ? tallyPoll(pollsAggregated) : new Map<string, OptionTally>(), [pollsAggregated]);

  // A host looking at a locked-in night that hasn't enough people.
  const open = voteSheet?.option;
  const openTally = open && tallies.get(open.id);
  const inCount = openTally?.yes ?? 0;
  const today = todayUkIso();
  const isShort = hostId !== null && open !== undefined && confirmedDates.has(open.game_date) && open.game_date >= today && inCount < quorum;
  const dropOuts = useDropOuts(isShort ? open.game_date : null, openTally ? [openTally.voters.yes, openTally.voters.maybe].join("|") : "");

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
            <p className="text-xs font-black tracking-[0.2em] uppercase text-cyan-300/80 mb-1">
              Game night planner
            </p>
            <h1 className="text-3xl md:text-4xl font-black tracking-tight uppercase leading-none bg-gradient-to-r from-white via-white to-[#39FF14] bg-clip-text text-transparent">
              Polls
            </h1>
            <p className="text-white/60 text-sm md:text-base mt-1.5">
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
            <p className="flex items-center gap-1.5 text-xs font-black tracking-[0.16em] uppercase text-[#39FF14] mb-2">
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
            <p className="flex items-center gap-1.5 text-xs font-black tracking-[0.16em] uppercase text-red-400 mb-2">
              <X size={11} aria-hidden="true" />
              Call it off
            </p>
            <p className="font-bold mb-1">Cancel {formatDateLong(cancelSheet.game_date)}?</p>
            <p className="text-white/60 text-sm mb-3">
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
            <CalendarIcon className="text-white/50" size={40} />
          </div>
          <h2 className="text-2xl font-black uppercase mb-2">No Calendar Data</h2>
          <p className="text-white/60 text-base mb-6">
            There are no initialized polls for this 6-month window.
          </p>
        </div>
      ) : (
        <>
          <NextNights
            poll={pollsAggregated}
            tallies={tallies}
            users={users}
            myUserId={me?.id}
            confirmedDates={confirmedDates}
            quorum={quorum}
            onOpenNight={(option) => setVoteSheet({ option, date: new Date(option.game_date + "T00:00:00") })}
            onAddAnswers={hostId ? openAnswers : undefined}
            stillToAnswer={(nights) => (answers.people ? stillToAnswer(answers.rowsFor(nights)) : null)}
          />

          <h2 className="flex items-center gap-1.5 mb-3 text-xs font-black tracking-[0.16em] uppercase text-[#39FF14]">
            <CalendarIcon size={12} aria-hidden="true" />
            Full calendar
          </h2>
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
                  className="inline-flex items-center gap-2 min-h-11 px-5 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-white/55 hover:text-white/70 font-black uppercase text-xs tracking-widest transition-colors"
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
        myUserId={me?.id}
        addedBy={Object.fromEntries(
          (pollsAggregated?.rsvps ?? []).flatMap((r) => (r.added_by && r.poll_option_id === voteSheet?.option.id ? [[r.user_id, r.added_by]] : [])),
        )}
        users={users}
        isSignedIn={me !== null}
        isAdmin={iAmAdmin}
        short={isShort ? { night: { date: open.game_date, startTime: open.start_time, today, inCount, quorum }, dropOuts } : null}
        onAddAnswer={hostId && voteSheet ? () => openAnswers(voteSheet.option) : undefined}
        onVote={(response) => {
          if (!me) {
            if (voteSheet) logInToVote(voteSheet.option, response);
            return;
          }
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
      <AnimatePresence>
        {answerNights && hostId && (
          <AnswersSheet
            key="answers"
            nights={answerNights}
            rsvps={pollsAggregated?.rsvps ?? NO_VOTES}
            answers={answers}
            hostId={hostId}
            users={users}
            onClose={() => setAnswerNights(null)}
          />
        )}
      </AnimatePresence>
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
      <p className="mt-3 pt-2.5 border-t border-dashed border-white/10 flex items-center gap-1.5 text-sm text-white/65">
        <Info size={12} className="text-cyan-300/70 shrink-0" aria-hidden="true" />
        Tap a day to vote and see who&apos;s in. The green number is how many are in.
      </p>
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
