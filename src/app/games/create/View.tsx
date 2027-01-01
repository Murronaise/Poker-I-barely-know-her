"use client";

import { settingsHere, venueHere } from "@/lib/groups/settings";
import { useEffect, useState, useMemo } from "react";
import dynamic from "next/dynamic";
import { useSearchParams } from "next/navigation";
import { useRouter } from "@/lib/groups/nav";
import { Check, ClipboardList, History, ChevronRight } from "@/components/icons";
import { AnimatePresence, motion } from "framer-motion";
import { toast } from "sonner";
import { getVenue, setVenue, getBlindTemplates, getStoredPlayers, type BlindTemplate } from "@/lib/local-store";
import { type HistoricalGame } from "@/lib/historical-games";
import { getEffectiveHistoricalGames, fetchEffectiveGames } from "@/lib/game-store";
import { isWin } from "@/lib/win-rule";
import { supabase } from "@/lib/supabase";
import { loadRegisteredPlayers } from "@/lib/registered-players";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";
import BackLink from "@/components/BackLink";
import { lookupIsAdmin } from "@/lib/auth";
import { keepList, keptList } from "@/lib/no-signal";
import { TEST_GAME_PARAM } from "@/lib/test-games";
import { useIsMounted } from "@/lib/use-hydration";
import { getLastGameSetup, matchRoster, saveLastGameSetup, type LastGameSetup } from "@/lib/last-game-setup";
import { loadRememberedChipSet, rememberChipSet, type ChipDenom } from "@/lib/chip-count";
import { formatMoney } from "@/lib/money";
import { gameDateKey, todayUk } from "@/lib/format";
import BlindScheduleEditor, { type ScheduleMode } from "@/components/BlindScheduleEditor";
import PlayingFor, { type Stakes } from "./_components/PlayingFor";
import { blindsFor, chipCount, USUAL_STACK } from "@/lib/points-night";
import { pointsNightsReady } from "@/lib/points-nights-db";
import { tournamentsReady } from "@/lib/games-db";
import SetupRail from "./_components/SetupRail";
import PlayerPickerStep from "./_components/PlayerPickerStep";
import { VenueStep, BlindsStep, TimerStep, BuyInStep } from "./_components/GameConfigSteps";
import GameSummaryFooter from "./_components/GameSummaryFooter";
import StartButton from "./_components/StartButton";
import TournamentStep, { USUAL_TOURNAMENT, type TournamentSetup } from "./_components/TournamentStep";
import { encodeTournamentParam, entryPence, levelsForNight } from "@/lib/tournament";
import {
  buildScheduleLevels,
  defaultCustomLevels,
  encodeScheduleParam,
  type BlindLevel,
  type ScheduleConfig,
} from "@/lib/blind-schedule";

const ChipsToHandOutSheet = dynamic(() => import("@/components/host-tools/ChipsToHandOutSheet"), { ssr: false });

/** How the group's nights normally start. */
const usual = () => {
  const { smallBlind, bigBlind, buyIn } = settingsHere();
  return { sb: smallBlind, bb: bigBlind, timer: 60, buyIn };
};

// Seed roster + win-rate / last-session badges derived from real session
// history. Registered (Supabase users) and locally-added players get merged
// in on mount inside the component — they have no stats, so the badge
// renderer just skips them.
export default function CreateGamePage() {
  const router = useRouter();
  const searchParams = useSearchParams();
  // Dynamic state for effective games (initialized to sync local overlays + seed)
  const mounted = useIsMounted();
  const [latest, setGames] = useState<HistoricalGame[]>(() => getEffectiveHistoricalGames());
  const games = useMemo(() => (mounted ? latest : getEffectiveHistoricalGames(true)), [mounted, latest]);

  // Load latest effective games asynchronously on mount
  useEffect(() => {
    let cancelled = false;
    const sb = createSupabaseBrowserClient();
    fetchEffectiveGames(sb).then((res) => {
      if (!cancelled) setGames(res);
    });
    return () => { cancelled = true; };
  }, []);

  // Derive playerStats and seedAvailablePlayers from the dynamic games list
  const { seedAvailablePlayers, playerStats } = useMemo(() => {
    const byName = new Map<string, { date: string; net: number; idx: number }[]>();
    games.forEach((g, idx) => {
      g.players.forEach((p) => {
        // Poker result only (food is settled separately), the same net the
        // leaderboards and profiles use, so win rates agree everywhere.
        const net = p.cashOut - p.buyIn;
        if (!byName.has(p.name)) byName.set(p.name, []);
        byName.get(p.name)!.push({ date: g.date, net, idx });
      });
    });

    const stats: Record<string, { winRate: number; lastResult: number | null }> = {};
    const names: string[] = [];
    byName.forEach((sessions, name) => {
      names.push(name);
      const wins = sessions.filter((s) => isWin(s.net)).length;
      const winRate = Math.round((wins / sessions.length) * 100);
      // Most recent session is the smallest idx (since list is recent-first).
      const mostRecent = sessions.length > 0 ? sessions.reduce((a, b) => (a.idx < b.idx ? a : b)) : null;
      stats[name] = { winRate, lastResult: mostRecent ? Number(mostRecent.net.toFixed(2)) : null };
    });

    return { seedAvailablePlayers: names.sort(), playerStats: stats };
  }, [games]);

  // Who's playing, and where that came from:
  //   nobody  nothing chosen yet
  //   hand    ticked one by one
  //   link    "Start game with these players" on the admin Tonight card
  //           (AdminHomeCards.tsx), one `players` param per name
  //   last    "Same as last time"
  //   poll    everyone who said yes to a night that's locked in
  // A list that arrives in one go is matched to the roster on every render,
  // not once: the roster is still loading at first, and newer players only
  // turn up at the end of it.
  const [choice, setChoice] = useState<{ names: string[]; from: "nobody" | "hand" | "link" | "last" | "poll" }>(() => {
    const names = searchParams.getAll("players");
    return { names, from: names.length > 0 ? "link" : "nobody" };
  });
  // Admin-only "test game": full live flow, never saved to stats/history.
  const [isAdminUser, setIsAdminUser] = useState(false);
  const [testMode, setTestMode] = useState(false);
  // A cash game, unless the host says otherwise. The others aren't offered until there's somewhere to save one.
  const [stakes, setStakes] = useState<Stakes>("money");
  const [stack, setStack] = useState(USUAL_STACK);
  // Null until it's heard back, which with no signal is never: go by the last yes.
  const [pointsReady, setPointsReady] = useState<boolean | null>(null);
  const [cupReady, setCupReady] = useState<boolean | null>(null);
  const canPlayForPoints = mounted && (pointsReady || keptList("points", false));
  const canPlayTournament = mounted && (cupReady || keptList("tournaments", false));
  const choices: Stakes[] = ["money", ...(canPlayForPoints ? ["points" as const] : []), ...(canPlayTournament ? ["tournament" as const] : [])];
  const forPoints = stakes === "points";
  const forTournament = stakes === "tournament";
  const forCash = stakes === "money";

  useEffect(() => {
    let cancelled = false;
    const sb = createSupabaseBrowserClient();
    pointsNightsReady(sb).then((ready) => !cancelled && setPointsReady(ready && keepList("points", true)));
    tournamentsReady(sb).then((ready) => !cancelled && setCupReady(ready && keepList("tournaments", true)));
    sb.auth.getUser().then(async ({ data }) => {
      const admin = await lookupIsAdmin(sb, data.user?.email);
      if (!cancelled) setIsAdminUser(admin);
    });
    return () => { cancelled = true; };
  }, []);
  const [avatarMap, setAvatarMap] = useState<Record<string, string>>({});
  const [heardPlayers, setExtraPlayers] = useState<string[] | null>(null);
  // Whoever was here last time, until it's heard back.
  const extraPlayers = useMemo(() => heardPlayers ?? (mounted ? keptList<string[]>("players", []) : []), [heardPlayers, mounted]);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const sb = createSupabaseBrowserClient();
      const registered = await loadRegisteredPlayers(sb);
      if (cancelled) return;
      const list: string[] = [];
      const seen = new Set<string>();
      registered.forEach((displayName, lower) => {
        if (!seen.has(lower)) {
          list.push(displayName);
          seen.add(lower);
        }
      });
      getStoredPlayers().forEach((p) => {
        const lower = p.name.toLowerCase();
        if (!seen.has(lower)) {
          list.push(p.name);
          seen.add(lower);
        }
      });
      // Nobody at all means it couldn't be fetched: use who was here last time.
      if (!cancelled) setExtraPlayers(registered.size > 0 ? list : [...new Set([...list, ...keptList<string[]>("players", [])])]);
    })();
    return () => { cancelled = true; };
  }, []);

  const availablePlayers = useMemo(() => {
    const merged = [...seedAvailablePlayers];
    const seenLower = new Set(seedAvailablePlayers.map((n) => n.toLowerCase()));
    extraPlayers.forEach((name) => {
      const lower = name.toLowerCase();
      if (!seenLower.has(lower)) {
        merged.push(name);
        seenLower.add(lower);
      }
    });
    return merged.sort((a, b) => a.localeCompare(b));
  }, [seedAvailablePlayers, extraPlayers]);

  // For a night with no signal: everyone who's played too, not only who has a login. No nights can mean
  // they couldn't be fetched, so that never replaces a longer list.
  useEffect(() => {
    if (heardPlayers && availablePlayers.length > 0 && (latest.length > 0 || keptList<string[]>("players", []).length === 0)) keepList("players", availablePlayers);
  }, [heardPlayers, latest, availablePlayers]);

  const selectedPlayers = useMemo(
    () => (choice.from === "hand" ? choice.names : matchRoster(choice.names, availablePlayers)),
    [choice, availablePlayers],
  );
  const pickByHand = (names: string[]) => setChoice({ names, from: "hand" });

  // Pull avatar URLs once on mount so the player picker shows real photos
  // instead of the initials fallback. Failures (missing env / offline) silently
  // leave the placeholder in place.
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const { data } = await supabase
          .from("players")
          .select("name, avatar_url");
        if (cancelled || !data) return;
        const map: Record<string, string> = {};
        data.forEach((p: { name: string; avatar_url?: string | null }) => {
          if (p.avatar_url) map[p.name] = p.avatar_url;
        });
        setAvatarMap(map);
      } catch {
        // ignore — fallback avatars are fine
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);
  const [smallBlind, setSmallBlind] = useState<number>(usual().sb);
  const [bigBlind, setBigBlind] = useState<number>(usual().bb);
  const [blindTimer, setBlindTimer] = useState<number>(usual().timer);
  // Default buy-in applied to every selected player on game start. 0 means
  // "leave blank, players type their own buy-in on the spreadsheet."
  const [defaultBuyIn, setDefaultBuyIn] = useState<number>(usual().buyIn);
  /** The chip values while "Chips to hand out" is open. */
  const [handOutSet, setHandOutSet] = useState<ChipDenom[] | null>(null);
  // Venue defaults to whatever the user last saved (or the group's usual place on
  // first run). Shown once mounted, so the first draw matches the server's.
  const [venue, setVenueState] = useState<string>(() =>
    typeof window === "undefined" ? venueHere() : getVenue(),
  );
  const [templates, setTemplates] = useState<BlindTemplate[]>(() =>
    typeof window === "undefined" ? [] : getBlindTemplates()
  );

  // Blind schedule (src/lib/blind-schedule.ts). Off by default: the live
  // clock then works as it always has. Step up and Double start from the
  // initial blinds and timer above, each with its own top; Custom is its own list. The cap and custom list
  // come back from the last game started here, so switching to one of them
  // picks up where the host left off.
  const [scheduleMode, setScheduleMode] = useState<ScheduleMode>("off");
  const [rememberedSchedule] = useState<ScheduleConfig | undefined>(() =>
    typeof window === "undefined" ? undefined : getLastGameSetup()?.schedule,
  );
  const [capBb, setCapBb] = useState<number>(() =>
    rememberedSchedule?.mode === "double" ? rememberedSchedule.capBb : 3.2,
  );
  const [stepCapBb, setStepCapBb] = useState<number>(() =>
    rememberedSchedule?.mode === "step" ? rememberedSchedule.capBb : 1,
  );
  const [customLevels, setCustomLevels] = useState<BlindLevel[]>(() =>
    rememberedSchedule?.mode === "custom"
      ? rememberedSchedule.levels
      : defaultCustomLevels(),
  );
  const scheduleConfig: ScheduleConfig =
    scheduleMode === "double"
      ? { mode: "double", sb: smallBlind, bb: bigBlind, minutes: blindTimer, capBb }
      : scheduleMode === "step"
        ? { mode: "step", sb: smallBlind, bb: bigBlind, minutes: blindTimer, capBb: stepCapBb }
        : scheduleMode === "custom"
          ? { mode: "custom", levels: customLevels }
          : { mode: "off" };
  const scheduleLevels = useMemo(
    () => buildScheduleLevels(scheduleConfig),
    // scheduleConfig is rebuilt every render; its inputs are the real deps.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [scheduleMode, smallBlind, bigBlind, blindTimer, capBb, stepCapBb, customLevels],
  );
  const [customSeeded, setCustomSeeded] = useState(false);
  const changeScheduleMode = (m: ScheduleMode) => {
    // First time into Custom (with nothing remembered from a past game):
    // start from the standard 10/20 to 50/100 list, using the timer already
    // on the form for each level. Later visits keep whatever was edited.
    if (m === "custom" && !customSeeded && rememberedSchedule?.mode !== "custom") {
      setCustomLevels(defaultCustomLevels(blindTimer));
      setCustomSeeded(true);
    }
    setScheduleMode(m);
  };

  // "Same as last time": prefer the setup remembered when a game was last
  // started on this device; otherwise the latest saved game's players and
  // venue, with the usual blinds. A saved game only knows the blinds it ENDED
  // on, which is no place to start the next one.
  const lastSetup = useMemo<LastGameSetup | null>(() => {
    const stored = mounted ? getLastGameSetup() : null;
    if (stored) return stored;
    const latest = games[0];
    if (!latest || latest.players.length < 2) return null;
    return {
      ...usual(),
      players: latest.players.map((p) => p.name),
      venue: latest.location || venueHere(),
    };
  }, [games, mounted]);

  // Poll pre-tick: once, and never over a choice the host has already made.
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const sb = createSupabaseBrowserClient();
        const today = todayUk();
        const limit = new Date(today);
        limit.setDate(limit.getDate() + 3);
        // A locked-in night is a "game-confirmed" row with its date as the ref
        // (see game-confirm.ts).
        const { data: locked } = await sb
          .from("push_sends")
          .select("ref")
          .eq("kind", "game-confirmed")
          .gte("ref", gameDateKey(today))
          .lte("ref", gameDateKey(limit))
          .order("ref")
          .limit(1);
        const night = (locked?.[0] as { ref: string } | undefined)?.ref;
        if (!night) return;
        const { data: options } = await sb.from("poll_options").select("id").eq("game_date", night);
        const { data: rsvps } = await sb
          .from("rsvps")
          .select("user_id")
          .in("poll_option_id", (options ?? []).map((o: { id: string }) => o.id))
          .eq("response", "yes");
        const ids = (rsvps ?? []).map((r: { user_id: string }) => r.user_id);
        if (ids.length === 0) return;
        const { data: users } = await sb.from("user_directory").select("player_name").in("user_id", ids);
        const names = (users ?? [])
          .map((u: { player_name: string | null }) => u.player_name)
          .filter((n): n is string => !!n);
        if (cancelled || names.length === 0) return;
        setChoice((now) => (now.from === "nobody" ? { names, from: "poll" } : now));
      } catch {
        // polls unavailable — skip pre-tick silently
      }
    })();
    return () => { cancelled = true; };
  }, []);
  const rsvpNote =
    choice.from === "poll" && selectedPlayers.length > 0
      ? `Ticked the ${selectedPlayers.length} who said they're in`
      : null;

  // Once last time's setup is loaded, Start Game shows right beside it.
  const [lastLoaded, setLastLoaded] = useState(false);
  const applyLastSetup = () => {
    if (!lastSetup) return;
    setChoice({ names: lastSetup.players, from: "last" });
    setSmallBlind(lastSetup.sb);
    setBigBlind(lastSetup.bb);
    setBlindTimer(lastSetup.timer);
    setDefaultBuyIn(lastSetup.buyIn);
    setVenueState(lastSetup.venue);
    const sched = lastSetup.schedule;
    if (sched?.mode === "double") setCapBb(sched.capBb);
    if (sched?.mode === "step") setStepCapBb(sched.capBb);
    if (sched?.mode === "custom") setCustomLevels(sched.levels);
    setScheduleMode(sched?.mode ?? "off");
    setLastLoaded(true);
  };
  // What the card says: last time's setup, then whatever is set up now.
  const shownSetup = !lastSetup
    ? null
    : lastLoaded
      ? {
          players: selectedPlayers.length,
          sb: smallBlind,
          bb: bigBlind,
          timer: blindTimer,
          buyIn: defaultBuyIn,
          schedule: scheduleMode,
          venue: venue.trim() || venueHere(),
        }
      : { ...lastSetup, players: matchRoster(lastSetup.players, availablePlayers).length, schedule: lastSetup.schedule?.mode ?? "off" };

  const togglePlayer = (player: string) =>
    pickByHand(
      selectedPlayers.includes(player) ? selectedPlayers.filter((p) => p !== player) : [...selectedPlayers, player],
    );
  const selectAll = () => pickByHand(availablePlayers);
  const clearAll = () => pickByHand([]);

  const applyBlindPreset = (sb: number, bb: number) => {
    setSmallBlind(sb);
    setBigBlind(bb);
  };

  const [cup, setCup] = useState<TournamentSetup>(USUAL_TOURNAMENT);

  const startTournament = () => {
    if (cup.state.prizePence === 0) {
      toast.error("Put something into the prizes first.");
      return;
    }
    const levels = levelsForNight(cup.hours, selectedPlayers.length, cup.state.buyBackLevels, cup.state.startingStack, cup.state.topUp);
    const isTest = testMode && isAdminUser;
    if (!isTest) setVenue(venue);
    const params = new URLSearchParams();
    selectedPlayers.forEach((p) => params.append("players", p));
    params.set("sb", levels[0].sb.toString());
    params.set("bb", levels[0].bb.toString());
    params.set("timer", levels[0].minutes.toString());
    params.set("schedule", encodeScheduleParam(levels));
    params.set("venue", venue.trim() || venueHere());
    params.set("buyin", (entryPence(cup.state) / 100).toString());
    params.set("tournament", encodeTournamentParam(cup.state));
    if (isTest) params.set(TEST_GAME_PARAM, "1");
    router.push(`/games/${Math.random().toString(36).substring(2, 9)}?${params.toString()}`);
  };

  const startPointsNight = () => {
    const isTest = testMode && isAdminUser;
    if (!isTest) setVenue(venue);
    const { sb, bb } = blindsFor(stack);
    const params = new URLSearchParams();
    selectedPlayers.forEach((p) => params.append("players", p));
    params.set("sb", String(sb));
    params.set("bb", String(bb));
    params.set("timer", String(blindTimer));
    params.set("venue", venue.trim() || venueHere());
    params.set("points", String(stack));
    if (isTest) params.set(TEST_GAME_PARAM, "1");
    router.push(`/games/${Math.random().toString(36).substring(2, 9)}?${params.toString()}`);
  };

  const startGame = () => {
    if (selectedPlayers.length < 2) {
      toast.error("Pick at least two players first.");
      return;
    }
    if (forTournament) {
      startTournament();
      return;
    }
    if (forPoints) {
      startPointsNight();
      return;
    }
    // A custom schedule has blinds of its own, checked below.
    if (scheduleMode !== "custom" && !(smallBlind > 0 && bigBlind > smallBlind)) {
      toast.error(smallBlind > 0 ? "The big blind needs to be more than the small one." : "Put in a small blind first.");
      return;
    }
    if (scheduleMode !== "off" && !scheduleLevels) {
      toast.error("The blind schedule has no levels in it. Add one, or switch it off.");
      return;
    }
    if (scheduleMode === "custom") {
      const bad = customLevels.findIndex((l) => !l.isBreak && !(l.sb > 0 && l.bb > l.sb && l.minutes > 0));
      if (bad >= 0) {
        toast.error(`Row ${bad + 1} of the blind schedule isn't right. The big blind needs to be more than the small one, and it needs at least a minute.`);
        return;
      }
    }
    const levels = scheduleMode === "off" ? null : scheduleLevels;
    // The live page starts on the schedule's first level.
    const startSb = levels ? levels[0].sb : smallBlind;
    const startBb = levels ? levels[0].bb : bigBlind;
    const startTimer = levels ? levels[0].minutes : blindTimer;

    const isTest = testMode && isAdminUser;
    // Persist the venue so it sticks across sessions — every future game
    // create form pre-fills with whatever the user last used. A test game
    // doesn't change the remembered venue.
    if (!isTest) {
      setVenue(venue);
      saveLastGameSetup({
        players: selectedPlayers,
        sb: smallBlind,
        bb: bigBlind,
        timer: blindTimer,
        buyIn: defaultBuyIn,
        venue: venue.trim() || venueHere(),
        schedule: scheduleConfig,
      });
    }

    const gameId = Math.random().toString(36).substring(2, 9);
    const params = new URLSearchParams();
    selectedPlayers.forEach((p) => params.append("players", p));
    params.set("sb", startSb.toString());
    params.set("bb", startBb.toString());
    params.set("timer", startTimer.toString());
    if (levels) params.set("schedule", encodeScheduleParam(levels));
    params.set("venue", venue.trim() || venueHere());
    if (defaultBuyIn > 0) params.set("buyin", defaultBuyIn.toString());
    if (isTest) params.set(TEST_GAME_PARAM, "1");

    router.push(`/games/${gameId}?${params.toString()}`);
  };

  return (
    <main
      className="flex-1 flex flex-col md:min-h-0 md:overflow-y-auto bg-[radial-gradient(circle_at_top,_rgba(57,255,20,0.06)_0%,_rgba(7,9,9,1)_60%)] text-[#FBF2E0] px-4 md:px-6 xl:px-12 py-5"
    >
      <BackLink fallbackHref="/games" fallbackLabel="Games" className="mb-4 shrink-0" />

      {/* Sheet header: the tournament director's clipboard for tonight. */}
      <header
        className="rise-in relative mb-4 shrink-0 rounded-2xl border border-white/10 bg-white/[0.04] backdrop-blur-xl overflow-hidden"
      >
        <div
          aria-hidden
          className="pointer-events-none absolute inset-0 opacity-[0.07] bg-[repeating-linear-gradient(0deg,transparent,transparent_23px,#FBF2E0_23px,#FBF2E0_24px)]"
        />
        <div
          aria-hidden
          className="pointer-events-none absolute -top-16 -right-16 w-48 h-48 rounded-full bg-[#7DFF62]/10 blur-3xl"
        />
        <div className="relative p-4 md:p-5">
          <div className="flex items-center gap-3">
            <div className="p-2.5 bg-[#7DFF62]/10 rounded-xl border border-[#7DFF62]/30 shrink-0 shadow-[0_0_18px_rgba(57,255,20,0.2)]">
              <ClipboardList className="text-[#7DFF62]" size={22} />
            </div>
            <div className="min-w-0">
              <p className="text-xs font-bold text-[#7DFF62]/70">
                Deal them in
              </p>
              <h1 className="text-2xl md:text-4xl font-black tracking-tight leading-none mt-1">
                New game
              </h1>
            </div>
          </div>
          <p className="text-white/60 text-sm md:text-base mt-3">
            Pick who&apos;s playing, set the blinds and the clock, then deal.
          </p>
          <SetupRail
            steps={forTournament ? [
              { label: "Players", accent: "green", ready: selectedPlayers.length >= 2 },
              { label: "Venue", accent: "pink", ready: venue.trim().length > 0 },
              { label: "Tournament", accent: "yellow", ready: true },
            ] : forPoints ? [
              { label: "Players", accent: "green", ready: selectedPlayers.length >= 2 },
              { label: "Venue", accent: "pink", ready: venue.trim().length > 0 },
              { label: "Timer", accent: "yellow", ready: blindTimer > 0 },
            ] : [
              { label: "Players", accent: "green", ready: selectedPlayers.length >= 2 },
              { label: "Venue", accent: "pink", ready: venue.trim().length > 0 },
              { label: "Blinds", accent: "cyan", ready: smallBlind > 0 && bigBlind > smallBlind },
              { label: "Timer", accent: "yellow", ready: blindTimer > 0 },
              { label: "Buy-in", accent: "green", ready: defaultBuyIn >= 0 },
              { label: "Schedule", accent: "cyan", ready: scheduleMode === "off" || !!scheduleLevels },
            ]}
          />
        </div>
      </header>

      {choices.length > 1 && (
        <PlayingFor choices={choices} stakes={stakes} onStakes={setStakes} stack={stack} onStack={setStack} />
      )}

      {shownSetup && forCash && (
        <div
          className={`rise-in mb-3 shrink-0 rounded-2xl border border-[#7DFF62]/50 bg-[#7DFF62]/[0.07] backdrop-blur-xl transition-all ${
            lastLoaded ? "" : "border-dashed hover:border-solid hover:bg-[#7DFF62]/[0.12] hover:shadow-[0_0_20px_rgba(57,255,20,0.4)]"
          }`}
        >
          <button type="button" onClick={applyLastSetup} className="group flex w-full items-center gap-3 px-4 py-3 text-left">
            <span className="p-2 bg-[#7DFF62]/10 rounded-xl border border-[#7DFF62]/25 shrink-0 group-hover:rotate-[-20deg] transition-transform">
              {lastLoaded ? (
                <Check className="text-[#7DFF62]" size={20} strokeWidth={3} aria-hidden="true" />
              ) : (
                <History className="text-[#7DFF62]" size={20} aria-hidden="true" />
              )}
            </span>
            <span className="flex flex-col min-w-0 flex-1">
              <span className="text-base font-black tracking-wide text-[#7DFF62]" aria-live="polite">
                {lastLoaded ? "Set up like last time" : "Same as last time"}
              </span>
              <span className="text-sm text-white/70">
                {shownSetup.players} players · {formatMoney(shownSetup.sb)}/{formatMoney(shownSetup.bb)} · {shownSetup.timer} min
                {shownSetup.buyIn > 0 ? ` · ${formatMoney(shownSetup.buyIn)} buy-in` : ""}
                {shownSetup.schedule === "double" ? " · blinds double" : shownSetup.schedule === "step" ? " · blinds step up" : shownSetup.schedule === "custom" ? " · custom schedule" : ""}
                {" · "}
                {shownSetup.venue}
              </span>
            </span>
            {!lastLoaded && (
              <ChevronRight className="text-[#7DFF62]/60 shrink-0 group-hover:translate-x-0.5 transition-transform" size={18} aria-hidden="true" />
            )}
          </button>
          {lastLoaded && (
            <motion.div
              initial={{ opacity: 0, y: -6 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.25 }}
              className="px-3 pb-3"
            >
              <StartButton disabled={selectedPlayers.length < 2} test={testMode && isAdminUser} onStart={startGame} />
              <p className="mt-2 text-center text-sm text-white/65">Or change anything below first.</p>
            </motion.div>
          )}
        </div>
      )}

      {/* Step 1 — players. Single horizontal strip; drag-/swipe-scroll if
          there are more cards than fit. Never grows vertically so the rest
          of the form stays on screen. */}
      <PlayerPickerStep
        availablePlayers={availablePlayers}
        selectedPlayers={selectedPlayers}
        playerStats={playerStats}
        avatarMap={avatarMap}
        rsvpNote={rsvpNote}
        onToggle={togglePlayer}
        onSelectAll={selectAll}
        onClearAll={clearAll}
      />

      {/* Steps 2–5 — Venue, Blinds, Timer, Buy-in: 2x2 grid on tablets and up */}
      <div className="grid md:grid-cols-2 gap-3 mb-3 shrink-0">
        <VenueStep venue={mounted ? venue : venueHere()} onVenueChange={setVenueState} />

        {forTournament && <TournamentStep setup={cup} onSetup={setCup} players={selectedPlayers.length} />}

        {forCash && <BlindsStep
          smallBlind={smallBlind}
          bigBlind={bigBlind}
          setSmallBlind={setSmallBlind}
          setBigBlind={setBigBlind}
          blindTimer={blindTimer}
          setBlindTimer={setBlindTimer}
          applyBlindPreset={applyBlindPreset}
          templates={mounted ? templates : []}
          setTemplates={setTemplates}
        />}

        {!forTournament && <TimerStep blindTimer={blindTimer} setBlindTimer={setBlindTimer} />}

        {forCash && <BuyInStep
          defaultBuyIn={defaultBuyIn}
          setDefaultBuyIn={setDefaultBuyIn}
          onHandOut={() => setHandOutSet(loadRememberedChipSet())}
        />}
      </div>

      <AnimatePresence>
        {handOutSet && (
          <ChipsToHandOutSheet
            chipSet={handOutSet}
            onChipSetChange={(set) => {
              rememberChipSet(set);
              setHandOutSet(set);
            }}
            amounts={[defaultBuyIn]}
            players={selectedPlayers.length || 8}
            onClose={() => setHandOutSet(null)}
          />
        )}
      </AnimatePresence>

      {forCash && <BlindScheduleEditor
        step={6}
        mode={scheduleMode}
        onMode={changeScheduleMode}
        capBb={scheduleMode === "step" ? stepCapBb : capBb}
        onCapBb={scheduleMode === "step" ? setStepCapBb : setCapBb}
        customLevels={customLevels}
        onCustomLevels={setCustomLevels}
        preview={scheduleMode === "off" ? null : scheduleLevels}
      />}

      <GameSummaryFooter
        selectedPlayers={selectedPlayers}
        venue={mounted ? venue : venueHere()}
        smallBlind={smallBlind}
        bigBlind={bigBlind}
        blindTimer={blindTimer}
        defaultBuyIn={defaultBuyIn}
        chipsEach={forPoints ? chipCount(stack) : null}
        scheduleMode={scheduleMode}
        tournament={forTournament ? cup : null}
        isAdminUser={isAdminUser}
        testMode={testMode}
        onTestModeChange={setTestMode}
        onStart={startGame}
      />
    </main>
  );
}
