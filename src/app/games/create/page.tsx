"use client";

import { useEffect, useState, useMemo, useRef } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import {
  Users,
  Timer,
  CircleDollarSign,
  Play,
  CheckCheck,
  X,
  Settings,
  MapPin,
  Coins,
  FlaskConical,
  History,
  CalendarCheck,
} from "lucide-react";
import { motion } from "framer-motion";
import PlayerAvatar from "@/components/PlayerAvatar";
import { toast } from "sonner";
import { getVenue, setVenue, DEFAULT_VENUE, getBlindTemplates, saveBlindTemplate, deleteBlindTemplate, getStoredPlayers, type BlindTemplate } from "@/lib/local-store";
import { type HistoricalGame } from "@/lib/historical-games";
import { getEffectiveHistoricalGames, fetchEffectiveGames } from "@/lib/game-store";
import { isWin } from "@/lib/win-rule";
import { supabase } from "@/lib/supabase";
import { loadRegisteredPlayers } from "@/lib/registered-players";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";
import BackLink from "@/components/BackLink";
import MoneySlider from "@/components/MoneySlider";
import { isAdminDb } from "@/lib/auth";
import { TEST_GAME_PARAM } from "@/lib/test-games";
import { getLastGameSetup, saveLastGameSetup, parseBlinds, type LastGameSetup } from "@/lib/last-game-setup";
import { formatMoney } from "@/lib/money";
import BlindScheduleEditor, { type ScheduleMode } from "@/components/BlindScheduleEditor";
import {
  buildScheduleLevels,
  encodeScheduleParam,
  roundBlind,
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

  const blindPresets = [
    { sb: 0.10, bb: 0.20, label: "£0.10 / £0.20" },
    { sb: 0.25, bb: 0.50, label: "£0.25 / £0.50" },
    { sb: 1, bb: 2, label: "£1 / £2" },
    { sb: 5, bb: 10, label: "£5 / £10" },
  ];

  const timerPresets = [10, 15, 20, 30];
  const buyInPresets = [0, 20, 25, 50, 100];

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
      : [
          { sb: 0.1, bb: 0.2, minutes: 60 },
          { sb: 0.2, bb: 0.4, minutes: 60 },
          { sb: 0.3, bb: 0.6, minutes: 60 },
          { sb: 0.4, bb: 0.8, minutes: 60 },
          { sb: 0.5, bb: 1.0, minutes: 60 },
        ],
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
  const changeScheduleMode = (m: ScheduleMode) => {
    // First time into Custom with the default list: start it from the
    // blinds and timer already on the form.
    if (m === "custom" && rememberedSchedule?.mode !== "custom" && scheduleMode !== "custom") {
      setCustomLevels(
        [1, 2, 4].map((k) => ({ sb: roundBlind(smallBlind * k), bb: roundBlind(bigBlind * k), minutes: blindTimer })),
      );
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
      className="flex-1 flex flex-col md:min-h-0 md:overflow-y-auto bg-[radial-gradient(circle_at_top,_rgba(57,255,20,0.05)_0%,_rgba(14,17,23,1)_60%)] text-[#FAFAFA] px-4 md:px-6 xl:px-12 py-5"
    >
      <BackLink fallbackHref="/games" fallbackLabel="Games" className="mb-4 shrink-0" />

      <div className="flex items-center gap-3 mb-5 shrink-0">
        <div className="p-2.5 bg-[#39FF14]/10 rounded-xl border border-[#39FF14]/20 shrink-0">
          <Settings className="text-[#39FF14]" size={22} />
        </div>
        <div>
          <h1 className="text-2xl md:text-4xl font-black tracking-tight uppercase leading-none">
            Configure Game
          </h1>
          <p className="text-white/50 text-base mt-2">
            Pick the table, set the blinds and timer.
          </p>
        </div>
      </div>

      {lastSetup && (
        <motion.button
          type="button"
          onClick={applyLastSetup}
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.3 }}
          className="w-full text-left mb-3 shrink-0 flex items-center gap-3 px-4 py-3 rounded-2xl bg-[#39FF14]/10 hover:bg-[#39FF14]/15 backdrop-blur-xl border border-[#39FF14]/40 hover:shadow-[0_0_20px_rgba(57,255,20,0.4)] transition-all"
        >
          <div className="p-2 bg-[#39FF14]/10 rounded-xl border border-[#39FF14]/20 shrink-0">
            <History className="text-[#39FF14]" size={20} />
          </div>
          <span className="flex flex-col min-w-0">
            <span className="text-sm md:text-base font-black tracking-widest uppercase text-[#39FF14]">
              Same as last time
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
        </motion.button>
      )}

      {/* Players selection — single horizontal strip; drag-/swipe-scroll if
          there are more cards than fit. Never grows vertically so the rest
          of the form stays on screen. */}
      <div className="bg-white/5 backdrop-blur-xl border border-white/10 rounded-2xl flex flex-col overflow-hidden mb-3 shrink-0">
        <div className="px-4 py-2.5 border-b border-white/10 flex items-center justify-between gap-3 flex-wrap shrink-0">
          <div className="flex items-center gap-3">
            <Users className="text-[#39FF14]" size={18} />
            <h2 className="text-base md:text-lg font-black tracking-widest uppercase">Select Players</h2>
            <span className="text-xs font-bold tracking-widest uppercase text-white/40 px-2 py-0.5 rounded-full bg-white/5 border border-white/10">
              {selectedPlayers.length} / {availablePlayers.length}
            </span>
            {rsvpNote && (
              <span className="inline-flex items-center gap-1 text-xs font-bold text-[#39FF14]/80">
                <CalendarCheck size={12} /> {rsvpNote}
              </span>
            )}
          </div>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={selectAll}
              className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-widest px-2.5 py-1 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 hover:border-[#39FF14]/40 text-white/70 hover:text-[#39FF14] transition-colors"
            >
              <CheckCheck size={12} /> Select All
            </button>
            <button
              type="button"
              onClick={clearAll}
              className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-widest px-2.5 py-1 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 hover:border-red-400/40 text-white/70 hover:text-red-400 transition-colors"
            >
              <X size={12} /> Clear
            </button>
          </div>
        </div>

        {/* Right-edge fade hints that the row scrolls when more players are
            hidden off-screen. Pointer-events-none so it doesn't intercept
            taps on the rightmost card. */}
        <div className="relative">
          <div className="overflow-x-auto overflow-y-hidden p-3">
            <div className="flex gap-2.5 min-w-min">
            {availablePlayers.map((player) => {
              const isSelected = selectedPlayers.includes(player);
              return (
                <button
                  key={player}
                  type="button"
                  onClick={() => togglePlayer(player)}
                  aria-pressed={isSelected}
                  aria-label={`${player}${playerStats[player] ? `, ${playerStats[player].winRate}% win rate` : ""}`}
                  className={`shrink-0 w-[112px] p-2.5 rounded-xl border cursor-pointer transition-all flex flex-col items-center gap-1.5 select-none focus:outline-none focus-visible:ring-2 focus-visible:ring-[#39FF14]/60 ${
                    isSelected
                      ? "bg-[#39FF14]/10 border-[#39FF14] shadow-[0_0_15px_rgba(57,255,20,0.2)]"
                      : "bg-black/20 border-white/10 hover:border-white/30 hover:bg-white/5"
                  }`}
                >
                  <PlayerAvatar
                    name={player}
                    avatarUrl={avatarMap[player]}
                    size={44}
                    isSelected={isSelected}
                    className="rounded-full border border-white/10"
                  />
                  <span
                    className={`font-bold text-xs ${isSelected ? "text-[#39FF14]" : "text-white/70"}`}
                  >
                    {player}
                  </span>
                  {playerStats[player] && (
                    <div className="flex items-center gap-1.5">
                      <span className={`text-xs font-bold tabular-nums ${isSelected ? "text-[#39FF14]/70" : "text-white/50"}`}>
                        {playerStats[player].winRate}%
                      </span>
                      {playerStats[player].lastResult !== null && (
                        <span className={`text-xs font-bold tabular-nums ${playerStats[player].lastResult! >= 0 ? "text-[#39FF14]/60" : "text-red-400/60"}`}>
                          {formatMoney(playerStats[player].lastResult!, { signed: true })}
                        </span>
                      )}
                    </div>
                  )}
                </button>
              );
            })}
            </div>
          </div>
          {/* Right-edge gradient — visible only when there's overflow. */}
          <div
            aria-hidden
            className="pointer-events-none absolute top-0 right-0 h-full w-10 bg-gradient-to-l from-[#0E1117] to-transparent"
          />
        </div>
      </div>

      {/* Venue + Blinds + Timer + Buy-in — 2x2 grid on tablets and up */}
      <div className="grid md:grid-cols-2 gap-3 mb-3 shrink-0">
        {/* Venue */}
        <div className="bg-white/5 backdrop-blur-xl border border-white/10 rounded-2xl p-4">
          <div className="flex items-center gap-3 mb-3">
            <MapPin className="text-pink-400" size={18} />
            <h2 className="text-base md:text-lg font-black tracking-widest uppercase">Venue</h2>
          </div>
          <input
            type="text"
            aria-label="Venue"
            value={venue}
            onChange={(e) => setVenueState(e.target.value)}
            placeholder={DEFAULT_VENUE}
            className="w-full bg-black/40 border border-white/10 rounded-xl px-3 py-2 text-white font-bold focus:outline-none focus:border-pink-400 focus:ring-1 focus:ring-pink-400 transition-all"
          />
          <p className="text-xs text-white/40 mt-2 font-bold tracking-widest uppercase">
            Where the game is being played — saved as your default for next time.
          </p>
        </div>

        <div className="bg-white/5 backdrop-blur-xl border border-white/10 rounded-2xl p-4">
          <div className="flex items-center gap-3 mb-3">
            <CircleDollarSign className="text-cyan-400" size={18} />
            <h2 className="text-base md:text-lg font-black tracking-widest uppercase">Initial Blinds</h2>
          </div>
          <div className="flex items-center gap-3">
            <div className="flex-1">
              <label htmlFor="create-game-sb" className="block text-xs font-bold text-white/50 uppercase mb-1">SB (£)</label>
              <input
                id="create-game-sb"
                type="number"
                step="0.01"
                value={smallBlind}
                onChange={(e) => setSmallBlind(parseFloat(e.target.value) || 0)}
                className="w-full bg-black/40 border border-white/10 rounded-xl px-3 py-2 text-white font-bold focus:outline-none focus:border-cyan-400 focus:ring-1 focus:ring-cyan-400 transition-all"
              />
            </div>
            <div className="flex-1">
              <label htmlFor="create-game-bb" className="block text-xs font-bold text-white/50 uppercase mb-1">BB (£)</label>
              <input
                id="create-game-bb"
                type="number"
                step="0.01"
                value={bigBlind}
                onChange={(e) => setBigBlind(parseFloat(e.target.value) || 0)}
                className="w-full bg-black/40 border border-white/10 rounded-xl px-3 py-2 text-white font-bold focus:outline-none focus:border-cyan-400 focus:ring-1 focus:ring-cyan-400 transition-all"
              />
            </div>
          </div>
          <div className="mt-3 flex flex-wrap gap-1.5">
            {blindPresets.map((p) => {
              const active = smallBlind === p.sb && bigBlind === p.bb;
              return (
                <button
                  key={p.label}
                  type="button"
                  onClick={() => applyBlindPreset(p.sb, p.bb)}
                  className={`text-xs font-bold tracking-widest uppercase min-h-11 px-3.5 sm:px-2.5 sm:py-1 sm:min-h-0 rounded-xl border transition-colors inline-flex items-center justify-center ${
                    active
                      ? "bg-cyan-400/15 border-cyan-400/60 text-cyan-300"
                      : "bg-black/30 border-white/10 text-white/60 hover:border-cyan-400/40 hover:text-cyan-300"
                  }`}
                >
                  {p.label}
                </button>
              );
            })}
          </div>

          {/* Save Template Button */}
          <div className="mt-4 pt-3 border-t border-white/10">
            <button
              type="button"
              onClick={() => {
                const templateName = `${formatMoney(smallBlind)} / ${formatMoney(bigBlind)} · ${blindTimer}m`;
                saveBlindTemplate({ name: templateName, sb: smallBlind, bb: bigBlind, timerMinutes: blindTimer });
                setTemplates(getBlindTemplates());
                toast.success(`Saved blind template: ${templateName}`);
              }}
              className="text-xs font-bold tracking-widest uppercase px-3 py-1.5 rounded-lg bg-[#39FF14]/10 hover:bg-[#39FF14]/20 border border-[#39FF14]/30 text-[#39FF14] transition-colors"
            >
              Save as Template
            </button>
          </div>

          {/* Saved Templates */}
          {templates.length > 0 && (
            <div className="mt-4 pt-3 border-t border-white/10">
              <p className="text-xs font-bold text-white/40 uppercase mb-2 tracking-widest">Saved Templates</p>
              <div className="flex flex-wrap gap-1.5">
                {templates.map((t) => {
                  const active = smallBlind === t.sb && bigBlind === t.bb && blindTimer === t.timerMinutes;
                  return (
                    <div
                      key={t.name}
                      className={`flex items-center gap-1 text-xs font-bold tracking-widest uppercase min-h-11 px-3.5 sm:px-2.5 sm:py-1 sm:min-h-0 rounded-lg border transition-colors ${
                        active
                          ? "bg-purple-400/15 border-purple-400/60 text-purple-300"
                          : "bg-black/30 border-white/10 text-white/60"
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => {
                          applyBlindPreset(t.sb, t.bb);
                          setBlindTimer(t.timerMinutes);
                        }}
                        className="hover:text-purple-300 transition-colors"
                      >
                        {t.name}
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          deleteBlindTemplate(t.name);
                          setTemplates(getBlindTemplates());
                          toast.success(`Deleted template: ${t.name}`);
                        }}
                        className="ml-1 text-red-400/60 hover:text-red-400 transition-colors"
                        title="Delete template"
                      >
                        <X size={12} />
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        <div className="bg-white/5 backdrop-blur-xl border border-white/10 rounded-2xl p-4">
          <div className="flex items-center gap-3 mb-3">
            <Timer className="text-yellow-400" size={18} />
            <h2 className="text-base md:text-lg font-black tracking-widest uppercase">Blind Timer</h2>
          </div>
          <label htmlFor="create-game-blind-timer" className="block text-xs font-bold text-white/50 uppercase mb-1">
            Increase every (mins)
          </label>
          <div className="relative">
            <input
              id="create-game-blind-timer"
              type="number"
              value={blindTimer}
              onChange={(e) => setBlindTimer(Number(e.target.value))}
              className="w-full bg-black/40 border border-white/10 rounded-xl px-3 py-2 text-white font-bold focus:outline-none focus:border-yellow-400 focus:ring-1 focus:ring-yellow-400 transition-all"
            />
            <span className="absolute right-3 top-1/2 -translate-y-1/2 text-white/40 font-bold text-sm">
              MINS
            </span>
          </div>
          <div className="mt-3 flex flex-wrap gap-1.5">
            {timerPresets.map((t) => {
              const active = blindTimer === t;
              return (
                <button
                  key={t}
                  type="button"
                  onClick={() => setBlindTimer(t)}
                  className={`text-xs font-bold tracking-widest uppercase min-h-11 px-3.5 sm:px-2.5 sm:py-1 sm:min-h-0 rounded-xl border transition-colors inline-flex items-center justify-center ${
                    active
                      ? "bg-yellow-400/15 border-yellow-400/60 text-yellow-300"
                      : "bg-black/30 border-white/10 text-white/60 hover:border-yellow-400/40 hover:text-yellow-300"
                  }`}
                >
                  {t}m
                </button>
              );
            })}
          </div>
        </div>

        {/* Buy-In — applied to every selected player on start */}
        <div className="bg-white/5 backdrop-blur-xl border border-white/10 rounded-2xl p-4">
          <div className="flex items-center gap-3 mb-3">
            <Coins className="text-[#39FF14]" size={18} />
            <h2 className="text-base md:text-lg font-black tracking-widest uppercase">Buy-In</h2>
          </div>
          <label htmlFor="create-game-default-buyin" className="block text-xs font-bold text-white/50 uppercase mb-1">
            Pre-fill every player with (£)
          </label>
          <div className="relative">
            <span className="absolute left-3 top-1/2 -translate-y-1/2 text-white/40 font-bold text-sm">£</span>
            <input
              id="create-game-default-buyin"
              type="number"
              min={0}
              step="0.01"
              value={defaultBuyIn === 0 ? "" : defaultBuyIn}
              onChange={(e) => setDefaultBuyIn(parseFloat(e.target.value) || 0)}
              placeholder="0"
              className="w-full bg-black/40 border border-white/10 rounded-xl pl-7 pr-3 py-2 text-white font-bold focus:outline-none focus:border-[#39FF14] focus:ring-1 focus:ring-[#39FF14] transition-all"
            />
          </div>
          <MoneySlider
            label="Buy-in for every player"
            value={defaultBuyIn}
            onChange={setDefaultBuyIn}
          />
          <div className="mt-3 flex flex-wrap gap-1.5">
            {buyInPresets.map((b) => {
              const active = defaultBuyIn === b;
              return (
                <button
                  key={b}
                  type="button"
                  onClick={() => setDefaultBuyIn(b)}
                  className={`text-xs font-bold tracking-widest uppercase min-h-11 px-3.5 sm:px-2.5 sm:py-1 sm:min-h-0 rounded-xl border transition-colors inline-flex items-center justify-center ${
                    active
                      ? "bg-[#39FF14]/15 border-[#39FF14]/60 text-[#39FF14]"
                      : "bg-black/30 border-white/10 text-white/60 hover:border-[#39FF14]/40 hover:text-[#39FF14]"
                  }`}
                >
                  {b === 0 ? "None" : `£${b}`}
                </button>
              );
            })}
          </div>
          <p className="text-xs text-white/40 mt-2 font-bold tracking-widest uppercase">
            Leave at £0 to start blank — buy-ins can still be edited live.
          </p>
        </div>
      </div>

      <BlindScheduleEditor
        mode={scheduleMode}
        onMode={changeScheduleMode}
        capBb={capBb}
        onCapBb={setCapBb}
        customLevels={customLevels}
        onCustomLevels={setCustomLevels}
        preview={scheduleMode === "off" ? null : scheduleLevels}
      />

      <div className="flex flex-col gap-2 shrink-0">
        {isAdminUser && (
          <label
            className={`flex items-center gap-3 px-4 py-3 rounded-2xl border cursor-pointer transition-colors ${
              testMode
                ? "bg-amber-400/10 border-amber-400/60"
                : "bg-white/5 border-white/10 hover:border-amber-400/40"
            }`}
          >
            <input
              type="checkbox"
              checked={testMode}
              onChange={(e) => setTestMode(e.target.checked)}
              className="w-5 h-5 accent-amber-400 shrink-0"
            />
            <FlaskConical className={testMode ? "text-amber-400" : "text-white/40"} size={18} />
            <span className="flex flex-col min-w-0">
              <span className={`text-sm font-black tracking-widest uppercase ${testMode ? "text-amber-400" : "text-white/80"}`}>
                Test game
              </span>
              <span className="text-xs text-white/50">
                Try features out. Never counts towards stats, history or settlements, and sends no notifications.
              </span>
            </span>
          </label>
        )}
        <button
          onClick={startGame}
          disabled={selectedPlayers.length < 2}
          className={`w-full py-3.5 rounded-2xl font-black text-lg tracking-widest uppercase flex items-center justify-center gap-3 transition-all ${
            selectedPlayers.length < 2
              ? "bg-white/10 text-white/30 cursor-not-allowed"
              : testMode && isAdminUser
                ? "bg-amber-400 text-black hover:bg-amber-300 shadow-[0_0_30px_rgba(251,191,36,0.4)]"
                : "bg-[#39FF14] text-black hover:bg-[#32e011] shadow-[0_0_30px_rgba(57,255,20,0.4)]"
          }`}
        >
          {testMode && isAdminUser ? <FlaskConical size={18} /> : <Play fill="currentColor" size={18} />}
          {testMode && isAdminUser ? "Start Test Session" : "Start Session"}
        </button>
        {selectedPlayers.length < 2 && (
          <p className="text-center text-xs font-bold tracking-widest uppercase text-red-400/80 animate-pulse mt-1">
            Select at least 2 players to start
          </p>
        )}
      </div>
    </motion.main>
  );
}
