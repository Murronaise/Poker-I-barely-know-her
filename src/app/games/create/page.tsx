"use client";

import { useEffect, useState, useMemo, useRef } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { ClipboardList, History, ChevronRight } from "lucide-react";
import { motion } from "framer-motion";
import { toast } from "sonner";
import { getVenue, setVenue, DEFAULT_VENUE, getBlindTemplates, getStoredPlayers, type BlindTemplate } from "@/lib/local-store";
import { type HistoricalGame } from "@/lib/historical-games";
import { getEffectiveHistoricalGames, fetchEffectiveGames } from "@/lib/game-store";
import { isWin } from "@/lib/win-rule";
import { supabase } from "@/lib/supabase";
import { loadRegisteredPlayers } from "@/lib/registered-players";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";
import BackLink from "@/components/BackLink";
import { isAdminDb } from "@/lib/auth";
import { TEST_GAME_PARAM } from "@/lib/test-games";
import { getLastGameSetup, saveLastGameSetup, parseBlinds, type LastGameSetup } from "@/lib/last-game-setup";
import { formatMoney } from "@/lib/money";
import BlindScheduleEditor, { type ScheduleMode } from "@/components/BlindScheduleEditor";
import SetupRail from "./_components/SetupRail";
import PlayerPickerStep from "./_components/PlayerPickerStep";
import { VenueStep, BlindsStep, TimerStep, BuyInStep } from "./_components/GameConfigSteps";
import GameSummaryFooter from "./_components/GameSummaryFooter";
import {
  buildScheduleLevels,
  defaultCustomLevels,
  encodeScheduleParam,
  type BlindLevel,
  type ScheduleConfig,
} from "@/lib/blind-schedule";

// Seed roster + win-rate / last-session badges derived from real session
// history. Registered (Supabase users) and locally-added players get merged
// in on mount inside the component — they have no stats, so the badge
// renderer just skips them.
export default function CreateGamePage() {
  const router = useRouter();
  // Dynamic state for effective games (initialized to sync local overlays + seed)
  const [games, setGames] = useState<HistoricalGame[]>(() => getEffectiveHistoricalGames());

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

  const [selectedPlayers, setSelectedPlayers] = useState<string[]>([]);
  // Admin-only "test game": full live flow, never saved to stats/history.
  const [isAdminUser, setIsAdminUser] = useState(false);
  const [testMode, setTestMode] = useState(false);

  useEffect(() => {
    let cancelled = false;
    const sb = createSupabaseBrowserClient();
    sb.auth.getUser().then(async ({ data }) => {
      const admin = await isAdminDb(sb, data.user?.email);
      if (!cancelled) setIsAdminUser(admin);
    });
    return () => { cancelled = true; };
  }, []);
  const [avatarMap, setAvatarMap] = useState<Record<string, string>>({});
  const [extraPlayers, setExtraPlayers] = useState<string[]>([]);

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
      if (!cancelled) setExtraPlayers(list);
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
  const [smallBlind, setSmallBlind] = useState<number>(0.10);
  const [bigBlind, setBigBlind] = useState<number>(0.20);
  const [blindTimer, setBlindTimer] = useState<number>(60);
  // Default buy-in applied to every selected player on game start. Starts at
  // £25, the group's standard buy-in. 0 means "leave blank, players type their
  // own buy-in on the spreadsheet."
  const [defaultBuyIn, setDefaultBuyIn] = useState<number>(25);
  // Venue defaults to whatever the user last saved (or "Toby's House" on first
  // run). Read lazily so SSR markup matches client.
  const [venue, setVenueState] = useState<string>(() =>
    typeof window === "undefined" ? DEFAULT_VENUE : getVenue(),
  );
  const [templates, setTemplates] = useState<BlindTemplate[]>(() =>
    typeof window === "undefined" ? [] : getBlindTemplates()
  );

  // Blind schedule (src/lib/blind-schedule.ts). Off by default: the live
  // clock then works as it always has. Auto-double starts from the initial
  // blinds and timer above; Custom is its own list. The cap and custom list
  // come back from the last game started here, so switching to one of them
  // picks up where the host left off.
  const [scheduleMode, setScheduleMode] = useState<ScheduleMode>("off");
  const [rememberedSchedule] = useState<ScheduleConfig | undefined>(() =>
    typeof window === "undefined" ? undefined : getLastGameSetup()?.schedule,
  );
  const [capBb, setCapBb] = useState<number>(() =>
    rememberedSchedule?.mode === "double" ? rememberedSchedule.capBb : 3.2,
  );
  const [customLevels, setCustomLevels] = useState<BlindLevel[]>(() =>
    rememberedSchedule?.mode === "custom"
      ? rememberedSchedule.levels
      : defaultCustomLevels(),
  );
  const scheduleConfig: ScheduleConfig =
    scheduleMode === "double"
      ? { mode: "double", sb: smallBlind, bb: bigBlind, minutes: blindTimer, capBb }
      : scheduleMode === "custom"
        ? { mode: "custom", levels: customLevels }
        : { mode: "off" };
  const scheduleLevels = useMemo(
    () => buildScheduleLevels(scheduleConfig),
    // scheduleConfig is rebuilt every render; its inputs are the real deps.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [scheduleMode, smallBlind, bigBlind, blindTimer, capBb, customLevels],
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
  // started on this device; otherwise fall back to the latest saved game
  // (players + venue, and blinds if its blinds string is parseable).
  const lastSetup = useMemo<LastGameSetup | null>(() => {
    const stored = typeof window === "undefined" ? null : getLastGameSetup();
    if (stored) return stored;
    const latest = games[0];
    if (!latest || latest.players.length < 2) return null;
    const blinds = parseBlinds(latest.blinds);
    return {
      players: latest.players.map((p) => p.name),
      sb: blinds?.sb ?? 0.1,
      bb: blinds?.bb ?? 0.2,
      timer: 15,
      buyIn: 0,
      venue: latest.location || DEFAULT_VENUE,
    };
  }, [games]);

  // Poll pre-tick: players who RSVP'd yes to a confirmed game date today (or
  // within the next 3 days) are ticked once, unless the user already touched
  // the selection.
  const [rsvpNote, setRsvpNote] = useState<string | null>(null);
  const touchedRef = useRef(false);
  const rsvpNamesRef = useRef<string[] | null>(null);

  const applyRsvpNames = (names: string[]) => {
    if (touchedRef.current || names.length === 0) return;
    const byLower = new Map(availablePlayers.map((p) => [p.toLowerCase(), p]));
    const matched = names
      .map((n) => byLower.get(n.toLowerCase()))
      .filter((n): n is string => !!n);
    if (matched.length === 0) return;
    setSelectedPlayers(matched);
    setRsvpNote(`Pre-selected ${matched.length} player${matched.length === 1 ? "" : "s"} who said they're in`);
  };

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const sb = createSupabaseBrowserClient();
        const now = new Date();
        const iso = (d: Date) =>
          `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
        const limit = new Date(now);
        limit.setDate(limit.getDate() + 3);
        const { data: polls } = await sb
          .from("polls")
          .select("id, confirmed_option_id")
          .eq("status", "confirmed")
          .not("confirmed_option_id", "is", null);
        const optionIds = (polls ?? []).map((p: { confirmed_option_id: string }) => p.confirmed_option_id);
        if (optionIds.length === 0) return;
        const { data: opts } = await sb
          .from("poll_options")
          .select("id, game_date")
          .in("id", optionIds)
          .gte("game_date", iso(now))
          .lte("game_date", iso(limit))
          .order("game_date");
        const opt = opts?.[0] as { id: string } | undefined;
        if (!opt) return;
        const { data: rsvps } = await sb
          .from("rsvps")
          .select("user_id")
          .eq("poll_option_id", opt.id)
          .eq("response", "yes");
        const ids = (rsvps ?? []).map((r: { user_id: string }) => r.user_id);
        if (ids.length === 0) return;
        const { data: users } = await sb.from("user_directory").select("player_name").in("user_id", ids);
        const names = (users ?? [])
          .map((u: { player_name: string | null }) => u.player_name)
          .filter((n): n is string => !!n);
        if (cancelled) return;
        rsvpNamesRef.current = names;
        applyRsvpNames(names);
      } catch {
        // polls unavailable — skip pre-tick silently
      }
    })();
    return () => { cancelled = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Players list may finish loading after the RSVPs did; retry until applied.
  useEffect(() => {
    if (rsvpNote || !rsvpNamesRef.current) return;
    applyRsvpNames(rsvpNamesRef.current);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [availablePlayers]);

  // Admin's "Tonight" card (src/components/admin/AdminHomeCards.tsx's
  // GameCard) deep-links here as /games/create?players=<name>&players=<name>…
  // for "Start game with these players" — one repeated `players` param per
  // confirmed ("in") name, same shape startGame() below writes when it
  // navigates away. Read once on mount, then resolved against
  // availablePlayers as that list finishes loading (that's built from two
  // async effects above, seedAvailablePlayers/extraPlayers, so it may still
  // be empty on the first pass). touchedRef is set synchronously as soon as
  // we see a `players` param — before either async effect above can resolve
  // — so this always wins over both the RSVP pre-tick and "Same as last
  // time", never gets silently overwritten by them.
  const searchParams = useSearchParams();
  const urlPlayersRef = useRef<string[] | null>(null);
  const [urlPlayersApplied, setUrlPlayersApplied] = useState(false);

  const applyUrlPlayers = (names: string[]) => {
    const byLower = new Map(availablePlayers.map((p) => [p.toLowerCase(), p]));
    const matched = names
      .map((n) => byLower.get(n.toLowerCase()))
      .filter((n): n is string => !!n);
    if (matched.length === 0) return;
    setSelectedPlayers(matched);
    setUrlPlayersApplied(true);
  };

  useEffect(() => {
    const names = searchParams.getAll("players");
    if (names.length === 0) return;
    touchedRef.current = true;
    urlPlayersRef.current = names;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Does the actual matching — on mount (availablePlayers already has its
  // initial value by then) and again whenever it grows, same shape as the
  // RSVP retry effect just above, since seedAvailablePlayers/extraPlayers
  // above may still be loading on the first pass.
  useEffect(() => {
    if (urlPlayersApplied || !urlPlayersRef.current) return;
    applyUrlPlayers(urlPlayersRef.current);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [availablePlayers]);

  const applyLastSetup = () => {
    if (!lastSetup) return;
    touchedRef.current = true;
    const byLower = new Map(availablePlayers.map((p) => [p.toLowerCase(), p]));
    const names = lastSetup.players
      .map((n) => byLower.get(n.toLowerCase()) ?? n)
      .filter((n) => byLower.has(n.toLowerCase()));
    setSelectedPlayers(names);
    setSmallBlind(lastSetup.sb);
    setBigBlind(lastSetup.bb);
    setBlindTimer(lastSetup.timer);
    setDefaultBuyIn(lastSetup.buyIn);
    setVenueState(lastSetup.venue);
    const sched = lastSetup.schedule;
    if (sched?.mode === "double") setCapBb(sched.capBb);
    if (sched?.mode === "custom") setCustomLevels(sched.levels);
    setScheduleMode(sched?.mode ?? "off");
    setRsvpNote(null);
    toast.success("Loaded last game's setup");
  };

  const togglePlayer = (player: string) => {
    touchedRef.current = true;
    setSelectedPlayers((prev) =>
      prev.includes(player) ? prev.filter((p) => p !== player) : [...prev, player]
    );
  };

  const selectAll = () => { touchedRef.current = true; setSelectedPlayers(availablePlayers); };
  const clearAll = () => { touchedRef.current = true; setSelectedPlayers([]); };

  const applyBlindPreset = (sb: number, bb: number) => {
    setSmallBlind(sb);
    setBigBlind(bb);
  };

  const startGame = () => {
    if (selectedPlayers.length < 2) {
      toast.error("Pick at least 2 players to start a game.");
      return;
    }
    if (bigBlind <= smallBlind) {
      toast.error("Big blind must be greater than the small blind.");
      return;
    }
    if (scheduleMode !== "off" && !scheduleLevels) {
      toast.error("The blind schedule has no valid levels. Fix it or switch it off.");
      return;
    }
    if (scheduleMode === "custom") {
      const bad = customLevels.findIndex((l) => !l.isBreak && !(l.sb > 0 && l.bb > l.sb && l.minutes > 0));
      if (bad >= 0) {
        toast.error(`Schedule row ${bad + 1}: big blind must be greater than the small blind, with at least 1 minute.`);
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
        venue: venue.trim() || DEFAULT_VENUE,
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
    params.set("venue", venue.trim() || DEFAULT_VENUE);
    if (defaultBuyIn > 0) params.set("buyin", defaultBuyIn.toString());
    if (isTest) params.set(TEST_GAME_PARAM, "1");

    router.push(`/games/${gameId}?${params.toString()}`);
  };

  return (
    <motion.main
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      transition={{ duration: 0.3 }}
      className="flex-1 flex flex-col md:min-h-0 md:overflow-y-auto bg-[radial-gradient(circle_at_top,_rgba(57,255,20,0.06)_0%,_rgba(14,17,23,1)_60%)] text-[#FAFAFA] px-4 md:px-6 xl:px-12 py-5"
    >
      <BackLink fallbackHref="/games" fallbackLabel="Games" className="mb-4 shrink-0" />

      {/* Sheet header: the tournament director's clipboard for tonight. */}
      <motion.header
        initial={{ opacity: 0, y: -8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.35, ease: "easeOut" }}
        className="relative mb-4 shrink-0 rounded-2xl border border-white/10 bg-white/[0.04] backdrop-blur-xl overflow-hidden"
      >
        <div
          aria-hidden
          className="pointer-events-none absolute inset-0 opacity-[0.07] bg-[repeating-linear-gradient(0deg,transparent,transparent_23px,#FAFAFA_23px,#FAFAFA_24px)]"
        />
        <div
          aria-hidden
          className="pointer-events-none absolute -top-16 -right-16 w-48 h-48 rounded-full bg-[#39FF14]/10 blur-3xl"
        />
        <div className="relative p-4 md:p-5">
          <div className="flex items-center gap-3">
            <div className="p-2.5 bg-[#39FF14]/10 rounded-xl border border-[#39FF14]/30 shrink-0 shadow-[0_0_18px_rgba(57,255,20,0.2)]">
              <ClipboardList className="text-[#39FF14]" size={22} />
            </div>
            <div className="min-w-0">
              <p className="font-mono text-[10px] md:text-xs font-bold tracking-[0.3em] uppercase text-[#39FF14]/70">
                TD Setup Sheet
              </p>
              <h1 className="text-2xl md:text-4xl font-black tracking-tight uppercase leading-none mt-1">
                Configure Game
              </h1>
            </div>
          </div>
          <p className="text-white/50 text-sm md:text-base mt-3">
            Work down the sheet: seat the table, set the blinds and the clock, then deal.
          </p>
          <SetupRail
            steps={[
              { label: "Players", accent: "green", ready: selectedPlayers.length >= 2 },
              { label: "Venue", accent: "pink", ready: venue.trim().length > 0 },
              { label: "Blinds", accent: "cyan", ready: smallBlind > 0 && bigBlind > smallBlind },
              { label: "Timer", accent: "yellow", ready: blindTimer > 0 },
              { label: "Buy-in", accent: "green", ready: defaultBuyIn >= 0 },
              { label: "Schedule", accent: "cyan", ready: scheduleMode === "off" || !!scheduleLevels },
            ]}
          />
        </div>
      </motion.header>

      {lastSetup && (
        <motion.button
          type="button"
          onClick={applyLastSetup}
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.3 }}
          className="group w-full text-left mb-3 shrink-0 flex items-center gap-3 px-4 py-3 rounded-2xl bg-[#39FF14]/[0.07] hover:bg-[#39FF14]/[0.12] backdrop-blur-xl border border-dashed border-[#39FF14]/50 hover:border-solid hover:shadow-[0_0_20px_rgba(57,255,20,0.4)] transition-all"
        >
          <div className="p-2 bg-[#39FF14]/10 rounded-xl border border-[#39FF14]/25 shrink-0 group-hover:rotate-[-20deg] transition-transform">
            <History className="text-[#39FF14]" size={20} />
          </div>
          <span className="flex flex-col min-w-0 flex-1">
            <span className="flex items-center gap-2">
              <span className="text-sm md:text-base font-black tracking-widest uppercase text-[#39FF14]">
                Same as last time
              </span>
              <span className="hidden sm:inline font-mono text-[10px] font-bold tracking-widest uppercase text-[#39FF14]/50">
                Reload last sheet
              </span>
            </span>
            <span className="text-xs md:text-sm text-white/60 truncate">
              {lastSetup.players.length} players · £{lastSetup.sb}/£{lastSetup.bb} · {lastSetup.timer} min
              {lastSetup.buyIn > 0 ? ` · £${lastSetup.buyIn} buy-in` : ""}
              {lastSetup.schedule?.mode === "double"
                ? " · auto-double"
                : lastSetup.schedule?.mode === "custom"
                  ? " · custom schedule"
                  : ""}{" "}
              · {lastSetup.venue}
            </span>
          </span>
          <ChevronRight className="text-[#39FF14]/60 shrink-0 group-hover:translate-x-0.5 transition-transform" size={18} />
        </motion.button>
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
        <VenueStep venue={venue} onVenueChange={setVenueState} />

        <BlindsStep
          smallBlind={smallBlind}
          bigBlind={bigBlind}
          setSmallBlind={setSmallBlind}
          setBigBlind={setBigBlind}
          blindTimer={blindTimer}
          setBlindTimer={setBlindTimer}
          applyBlindPreset={applyBlindPreset}
          templates={templates}
          setTemplates={setTemplates}
        />

        <TimerStep blindTimer={blindTimer} setBlindTimer={setBlindTimer} />

        <BuyInStep defaultBuyIn={defaultBuyIn} setDefaultBuyIn={setDefaultBuyIn} />
      </div>

      <BlindScheduleEditor
        step={6}
        mode={scheduleMode}
        onMode={changeScheduleMode}
        capBb={capBb}
        onCapBb={setCapBb}
        customLevels={customLevels}
        onCustomLevels={setCustomLevels}
        preview={scheduleMode === "off" ? null : scheduleLevels}
      />

      <GameSummaryFooter
        selectedPlayers={selectedPlayers}
        venue={venue}
        smallBlind={smallBlind}
        bigBlind={bigBlind}
        blindTimer={blindTimer}
        defaultBuyIn={defaultBuyIn}
        scheduleMode={scheduleMode}
        isAdminUser={isAdminUser}
        testMode={testMode}
        onTestModeChange={setTestMode}
        onStart={startGame}
      />
    </motion.main>
  );
}
