"use client";

import { SkeletonCard } from "@/components/Skeleton";
import LoadErrorNotice from "@/components/LoadErrorNotice";

import { getSignedInUser } from "@/lib/supabase/current-user";
import { useState, useEffect, useMemo, useCallback, useRef } from "react";
import Link from "next/link";
import { motion } from "framer-motion";
import {
  Calendar as CalendarIcon, Lock, ShieldAlert, Users, Trophy, Send, Loader2
} from "lucide-react";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";
import { lookupIsAdmin } from "@/lib/auth";
import { Poll, PollOption, Rsvp, PollWithDetails, RsvpResponse, OptionTally, tallyPoll, currentOrNextBoundaryPair, overlayPendingVotes, type PendingVote } from "@/lib/polls";
import { toast } from "sonner";
import { fetchPlayerAvatars } from "@/lib/player-avatars";
import { optimizedAvatarSrc } from "@/components/PlayerAvatar";
import { buildWhatsAppReminder } from "@/lib/poll-reminder";
import { posterVersion } from "@/lib/poster-version";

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

export default function PollsCalendarClient() {
  const supabase = createSupabaseBrowserClient();

  const [baseDate, setBaseDate] = useState(() => {
    const d = todayUk();
    d.setDate(1);
    return d;
  });
  const [pollsAggregated, setPollsAggregated] = useState<PollWithDetails | null>(null);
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
  // The day a "Cancel this game night" tap opened the confirm sheet for.
  const [cancelSheet, setCancelSheet] = useState<PollOption | null>(null);
  // Checked by default (mirrors the approved mockup): also send "Game's off".
  const [cancelAlert, setCancelAlert] = useState(true);
  const [cancelBusy, setCancelBusy] = useState(false);
  // ?date=YYYY-MM-DD (from a notification tap or a link): show that day's
  // month and scroll to / highlight the day once the calendar has loaded.
  const [focusIso, setFocusIso] = useState<string | null>(null);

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

  const loadData = useCallback(async () => {
    if (!hasLoadedRef.current) setLoading(true);
    setLoadFailed(false);
    const seqAtStart = rsvpSeqRef.current;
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

      const [{ data: optionsData }, { data: rsvpsData }, { data: usersData }, { data: playersData }, { data: confirmedData }] = await Promise.all([
        supabase.from("poll_options").select("*").in("poll_id", pollIds).order("game_date"),
        supabase.from("rsvps").select("*").in("poll_id", pollIds),
        supabase.from("user_directory").select("user_id, player_name"),
        fetchPlayerAvatars(supabase),
        // Missing table (migration not applied) just means nothing confirmed.
        supabase.from("push_sends").select("ref").eq("kind", "game-confirmed"),
      ]);
      setConfirmedDates(new Set(((confirmedData ?? []) as { ref: string }[]).map((r) => r.ref)));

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
  }, [supabase, baseDate]);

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

  const handleVote = async (optionId: string, response: RsvpResponse) => {
    if (!me || !pollsAggregated) {
      toast.error("You must be logged in to vote.");
      return;
    }
    // A second tap while this day's request is still running would act on the temporary id.
    if (pendingVotesRef.current.has(optionId)) return;
    const option = pollsAggregated.options.find(o => o.id === optionId);
    if (!option) return;
    const myId = me.id;
    const targetPollId = option.poll_id;

    const existing = pollsAggregated.rsvps.find((r) => r.user_id === myId && r.poll_option_id === optionId) ?? null;
    if (existing?.id.startsWith("temp-")) return;
    const toggleOff = existing?.response === response;
    const now = new Date().toISOString();
    const optimistic: Rsvp | null = toggleOff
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
      if (toggleOff && existing) {
        const { error } = await supabase.from("rsvps").delete().eq("id", existing.id);
        if (error) throw error;
      } else if (existing) {
        const { error } = await supabase.from("rsvps").update({ response }).eq("id", existing.id);
        if (error) throw error;
      } else {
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
      return;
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
      if (!pollsData) return;
      const { data: latestRsvps } = await supabase.from("rsvps").select("*").in("poll_id", pollsData.map(p => p.id));
      // Skip if another vote or refetch started meanwhile; it brings its own, newer read.
      if (!latestRsvps || seq !== rsvpSeqRef.current) return;
      setPollsAggregated((p) =>
        p ? { ...p, rsvps: overlayPendingVotes(latestRsvps as Rsvp[], pendingVotesRef.current) } : p,
      );
    } catch (err) {
      console.warn("[polls] rsvp refetch failed:", err);
    }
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

  const tallies = useMemo(() => pollsAggregated ? tallyPoll(pollsAggregated) : new Map<string, OptionTally>(), [pollsAggregated]);

  return (
    <motion.main
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      className="flex-1 md:overflow-auto bg-[radial-gradient(circle_at_top,_rgba(57,255,20,0.05)_0%,_rgba(14,17,23,1)_60%)] text-[#FAFAFA] px-4 md:px-6 xl:px-12 py-5"
    >

      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-8">
        <div className="flex items-center gap-3">
          <div className="p-2.5 bg-[#39FF14]/10 rounded-xl border border-[#39FF14]/20">
            <CalendarIcon className="text-[#39FF14]" size={22} />
          </div>
          <div>
            <h1 className="text-2xl md:text-4xl font-black tracking-tight uppercase leading-none">
              Rolling Poll
            </h1>
            <p className="text-white/50 text-base mt-2">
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
            className="w-full max-w-sm bg-[#0E1117] border border-white/10 rounded-2xl p-4 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
            role="dialog"
            aria-label="Confirm push reminder"
          >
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
            className="w-full max-w-sm bg-[#0E1117] border border-white/10 rounded-2xl p-4 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
            role="dialog"
            aria-label="Cancel this game night"
          >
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
        <div className="mb-8 bg-yellow-500/10 border border-yellow-500/30 rounded-2xl p-5 shadow-[0_0_20px_rgba(234,179,8,0.1)] flex items-center justify-between flex-wrap gap-4">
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
        <div className="bg-white/5 border border-white/10 rounded-2xl p-12 text-center max-w-2xl mx-auto mt-12">
          <CalendarIcon className="text-white/20 mx-auto mb-4" size={48} />
          <h2 className="text-2xl font-black uppercase mb-2">No Calendar Data</h2>
          <p className="text-white/50 text-base mb-6">
            There are no initialized polls for this 6-month window.
          </p>
        </div>
      ) : (
        <>
          <TopSummaryBanner poll={pollsAggregated} tallies={tallies} users={users} />
          
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {Array.from({ length: 6 }).map((_, idx) => {
              const mDate = new Date(baseDate);
              mDate.setMonth(mDate.getMonth() + idx);
              return (
                <MonthGrid
                  key={mDate.toISOString()}
                  year={mDate.getFullYear()}
                  month={mDate.getMonth()}
                  poll={pollsAggregated}
                  tallies={tallies}
                  users={users}
                  myUserId={me?.id}
                  onToggleVote={(optId) => handleVote(optId, "yes")}
                  confirmedDates={confirmedDates}
                  onConfirmDate={iAmAdmin ? handleConfirmDate : undefined}
                  onCancelNight={iAmAdmin ? handleOpenCancelSheet : undefined}
                  focusIso={focusIso}
                />
              );
            })}
          </div>
        </>
      )}
    </motion.main>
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

  return (
    <div className="mb-8 bg-gradient-to-r from-[#39FF14]/10 to-transparent border border-[#39FF14]/30 rounded-2xl p-5 md:p-6 shadow-[0_0_30px_rgba(57,255,20,0.05)]">
      <div className="flex items-start justify-between flex-wrap gap-4">
        <div>
          <div className="flex items-center gap-2 mb-2">
            <Trophy className="text-[#39FF14]" size={18} />
            <span className="text-xs font-black tracking-widest uppercase text-[#39FF14]">
              Upcoming Weekend Leader
            </span>
          </div>
          <p className="text-2xl font-black uppercase tracking-tight text-white mb-1">
            {formatDateLong(leaderInfo.leader.game_date)}
          </p>
          <p className="text-sm font-semibold text-white/60">
            {leaderInfo.leader.label} · {leaderInfo.tally.yes} ({leaderInfo.tally.voters.yes.map(uid => users[uid]?.player_name || "Unknown").join(", ")})
          </p>
        </div>
        
        <div className="flex items-center gap-3">
          <Link
            href={`/games/poll?date=${leaderInfo.leader.game_date}`}
            className="inline-flex items-center justify-center px-5 py-2.5 rounded-xl bg-[#39FF14] text-black font-black uppercase text-sm tracking-widest hover:shadow-[0_0_20px_rgba(57,255,20,0.5)] transition-shadow"
          >
            RSVP
          </Link>
        </div>
      </div>
    </div>
  );
}

// --- Day Cell ---
function DayCell({ date, iso, option, tally, myVote, users, onToggleVote, isConfirmed, onConfirmDate, onCancelNight, isFocused }: { date: Date, iso: string, option: PollOption | undefined, tally: OptionTally | null | undefined, myVote: string | null | undefined, users: UserMap, onToggleVote: (id: string) => void, isConfirmed: boolean, onConfirmDate?: (option: PollOption) => void, onCancelNight?: (option: PollOption) => void, isFocused?: boolean }) {
  const timerRef = useRef<NodeJS.Timeout | null>(null);
  const isLongPressRef = useRef(false);
  const activeToastIdRef = useRef<string | number | null>(null);

  const handlePointerDown = () => {
    if (!option) return;
    isLongPressRef.current = false;
    timerRef.current = setTimeout(() => {
      isLongPressRef.current = true;
      const yesUsers = tally?.voters.yes.map(uid => users[uid] || { player_name: "Unknown", avatar_url: null }) || [];
      // Admin-only "Confirm this date" for today or later, not yet locked in.
      const isPastDay = date < todayUk();
      const canConfirm = Boolean(onConfirmDate) && !isConfirmed && !isPastDay;
      // Admin-only "Cancel this game night" for an already-locked-in day.
      // Unlike confirming, this is allowed on a past day too: a night that
      // got confirmed (by hand or by the auto-confirm cron) and then fell
      // through shouldn't be stuck showing as "confirmed" on the calendar
      // feed and reminders forever just because its date has passed.
      const canCancel = Boolean(onCancelNight) && isConfirmed;

      activeToastIdRef.current = toast.custom((t) => (
        <div className="bg-[#1a1f29] border border-[#39FF14]/30 rounded-2xl p-6 shadow-2xl text-white w-full min-w-[240px] max-w-[340px]">
          <div className="flex items-center justify-between mb-5">
            <div className="flex items-center gap-3">
              <Users size={24} className="text-[#39FF14]" />
              <h4 className="font-black tracking-widest uppercase text-[#39FF14] text-2xl">Players</h4>
            </div>
            {isConfirmed && (
              <span className="inline-flex items-center gap-1 px-2 py-1 rounded-md text-[10px] font-black tracking-widest uppercase text-[#39FF14] bg-[#39FF14]/10 border border-[#39FF14]/30">
                <Lock size={10} />
                Confirmed
              </span>
            )}
          </div>
          <div className="flex flex-col gap-4 max-h-72 overflow-y-auto pr-2">
            {yesUsers.length > 0 ? (
              yesUsers.map((u, i) => (
                <div key={i} className="flex items-center gap-4">
                  {u.avatar_url ? (
                    /* eslint-disable-next-line @next/next/no-img-element */
                    <img {...optimizedAvatarSrc(u.avatar_url, 48)} alt={u.player_name} className="w-12 h-12 rounded-full object-cover border border-white/10 bg-white/5 shadow-md" />
                  ) : (
                    <div className="w-12 h-12 rounded-full bg-white/10 flex items-center justify-center border border-white/10 shadow-md">
                      <span className="text-lg font-black text-white/60">{u.player_name.charAt(0).toUpperCase()}</span>
                    </div>
                  )}
                  <span className="text-xl font-bold tracking-tight">{u.player_name}</span>
                </div>
              ))
            ) : (
              <span className="text-white/50 text-lg italic">No votes yet</span>
            )}
          </div>
          {canConfirm && option && (
            <button
              type="button"
              onClick={() => {
                toast.dismiss(t);
                onConfirmDate?.(option);
              }}
              className="mt-5 w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-[#39FF14] text-black font-black uppercase text-sm tracking-widest hover:shadow-[0_0_20px_rgba(57,255,20,0.5)] transition-shadow"
            >
              <Lock size={14} />
              Confirm this date
            </button>
          )}
          {canCancel && option && (
            <button
              type="button"
              onClick={() => {
                toast.dismiss(t);
                onCancelNight?.(option);
              }}
              className="mt-5 w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-red-500/15 hover:bg-red-500/25 border border-red-500/40 text-red-400 font-black uppercase text-sm tracking-widest transition-colors"
            >
              Cancel this game night
            </button>
          )}
        </div>
      ), { duration: canConfirm || canCancel ? 8000 : 4000 });

      if (window.navigator && window.navigator.vibrate) {
        window.navigator.vibrate(50);
      }
    }, 500);
  };

  const handlePointerUp = () => {
    if (timerRef.current) clearTimeout(timerRef.current);
    if (isLongPressRef.current && activeToastIdRef.current !== null) {
      toast.dismiss(activeToastIdRef.current);
      activeToastIdRef.current = null;
    }
  };

  const handleClick = (e: React.MouseEvent) => {
    if (timerRef.current) clearTimeout(timerRef.current);
    if (isLongPressRef.current) {
      e.preventDefault();
      e.stopPropagation();
      return;
    }
    if (option) onToggleVote(option.id);
  };

  const handleContextMenu = (e: React.MouseEvent) => {
    if (option) e.preventDefault();
  };

  let btnClass = "aspect-square rounded-lg flex flex-col items-center justify-center relative transition-all border text-sm font-semibold ";
  
  if (option) {
    if (myVote === "yes") {
      if (option.is_bank_holiday) {
        btnClass += "border-yellow-400 bg-yellow-400 text-black hover:bg-yellow-500 shadow-[0_0_15px_rgba(234,179,8,0.4)] cursor-pointer";
      } else {
        btnClass += "border-[#39FF14] bg-[#39FF14] text-black hover:bg-[#32e612] shadow-[0_0_15px_rgba(57,255,20,0.4)] cursor-pointer";
      }
    } else {
      if (option.is_bank_holiday) {
        btnClass += "border-yellow-500/40 bg-yellow-500/10 text-yellow-400 hover:border-yellow-400 hover:shadow-[0_0_10px_rgba(234,179,8,0.3)] cursor-pointer";
      } else {
        btnClass += "border-[#39FF14]/30 bg-[#39FF14]/5 text-[#39FF14] hover:border-[#39FF14] hover:shadow-[0_0_10px_rgba(57,255,20,0.3)] cursor-pointer";
      }
    }
  } else {
    btnClass += "border-transparent text-white/30 cursor-default";
  }

  const isPast = date < todayUk();
  if (isPast && option) {
    if (myVote === "yes") {
      btnClass = btnClass.replace("border-[#39FF14]", "border-white/20").replace("bg-[#39FF14]", "bg-white/20").replace("text-black", "text-white").replace("shadow-[0_0_15px_rgba(57,255,20,0.4)]", "");
      btnClass = btnClass.replace("border-yellow-400", "border-white/20").replace("bg-yellow-400", "bg-white/20").replace("text-black", "text-white").replace("shadow-[0_0_15px_rgba(234,179,8,0.4)]", "");
    } else {
      btnClass = btnClass.replace("border-[#39FF14]/30", "border-white/10").replace("bg-[#39FF14]/5", "bg-black/20").replace("text-[#39FF14]", "text-white/40");
      btnClass = btnClass.replace("border-yellow-500/40", "border-white/10").replace("bg-yellow-500/10", "bg-black/20").replace("text-yellow-400", "text-white/40");
    }
  }

  const yesVoters = tally?.voters.yes.map(uid => users[uid]?.player_name || "Unknown").join(", ") || "";
  let tooltip = "";
  if (option) {
    tooltip = `${option.label}`;
    if (isConfirmed) tooltip += `\nConfirmed`;
    if (yesVoters) tooltip += `\nYes: ${yesVoters}`;
    else tooltip += `\nNo votes yet`;
  }

  return (
    <button
      id={`day-${iso}`}
      aria-current={isFocused ? "date" : undefined}
      className={btnClass + " select-none touch-manipulation scroll-mt-24" + (isFocused ? " ring-2 ring-cyan-300 ring-offset-2 ring-offset-[#0E1117] shadow-[0_0_20px_rgba(103,232,249,0.5)]" : "")}
      onPointerDown={handlePointerDown}
      onPointerUp={handlePointerUp}
      onPointerLeave={handlePointerUp}
      onPointerCancel={handlePointerUp}
      onClick={handleClick}
      onContextMenu={handleContextMenu}
      disabled={!option}
      title={tooltip}
      style={{ WebkitTouchCallout: "none" }}
    >
      <span>{date.getDate()}</span>
      {isConfirmed && option && (
        <Lock
          size={9}
          aria-label="Confirmed"
          className={`absolute top-1 right-1 ${myVote === "yes" && !isPast ? "text-black/60" : "text-[#39FF14]"}`}
        />
      )}
      {tally && tally.yes > 0 && myVote !== "yes" && (
        <div className="absolute bottom-1 w-full flex justify-center gap-0.5">
          <span className={`text-[10px] leading-none font-bold ${option?.is_bank_holiday ? 'text-yellow-400' : 'text-[#39FF14]'}`}>
            {tally.yes}
          </span>
        </div>
      )}
      {tally && tally.yes > 0 && myVote === "yes" && (
        <div className="absolute bottom-1 w-full flex justify-center gap-0.5">
          <span className="text-[10px] leading-none font-bold text-black/60">
            {tally.yes}
          </span>
        </div>
      )}
    </button>
  );
}

// --- Month Grid ---
function MonthGrid({ year, month, poll, tallies, users, myUserId, onToggleVote, confirmedDates, onConfirmDate, onCancelNight, focusIso }: { year: number, month: number, poll: PollWithDetails, tallies: Map<string, OptionTally>, users: UserMap, myUserId?: string, onToggleVote: (optionId: string) => void, confirmedDates: Set<string>, onConfirmDate?: (option: PollOption) => void, onCancelNight?: (option: PollOption) => void, focusIso?: string | null }) {
  const monthName = new Date(year, month, 1).toLocaleDateString("en-GB", { month: "long" });
  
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
    <div className="bg-white/5 border border-white/10 rounded-2xl p-4">
      <h3 className="text-lg font-black uppercase tracking-widest text-[#39FF14] mb-4 text-center">{monthName}</h3>
      <div className="grid grid-cols-7 gap-1 text-center mb-2">
        {["M", "T", "W", "T", "F", "S", "S"].map((d, i) => (
          <div key={i} className="text-[10px] font-bold text-white/30 uppercase">{d}</div>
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
              users={users}
              onToggleVote={onToggleVote}
              isConfirmed={confirmedDates.has(iso)}
              onConfirmDate={onConfirmDate}
              onCancelNight={onCancelNight}
              isFocused={focusIso === iso}
            />
          );
        })}
      </div>
    </div>
  );
}

// --- Utils ---

/**
 * "Today" as a local midnight Date whose year/month/day match the UK's
 * calendar date, not the visitor's own timezone. Someone viewing from far
 * from the UK can have a local midnight that falls on a different UK
 * calendar day (even a different year, right around New Year), which made
 * "is this today/in the past" checks below wrong for them. Built the same
 * way as src/lib/push-sends.ts's todayIsoLondon (server-only, so not
 * imported into this client component), then turned into a plain Date so
 * the existing Y/M/D comparisons here keep working unchanged.
 */
function todayUk(): Date {
  const iso = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Europe/London",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
  const [y, m, d] = iso.split("-").map((n) => parseInt(n, 10));
  return new Date(y, m - 1, d);
}

function formatDateLong(iso: string): string {
  return new Date(iso + "T00:00:00").toLocaleDateString("en-GB", {
    weekday: "long", day: "numeric", month: "long", year: "numeric",
  });
}

/**
 * "2026-12-05" -> "Sat 5 Dec". Same format as src/lib/push-sends.ts's
 * formatIsoDateShort (used in the "Game's off" push copy), kept as a local
 * copy because that module is server-only (see todayUk() above) and isn't
 * imported into this client component.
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

function toIsoDate(d: Date): string {
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  const dd = String(d.getDate()).padStart(2, "0");
  return `${yyyy}-${mm}-${dd}`;
}
