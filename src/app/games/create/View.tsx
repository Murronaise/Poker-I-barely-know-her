"use client";

import { settingsHere, venueHere } from "@/lib/groups/settings";
import { useEffect, useState, useMemo } from "react";
import dynamic from "next/dynamic";
import { useSearchParams } from "next/navigation";
import { useRouter } from "@/lib/groups/nav";
import { Brass, Check, ChevronRight } from "@/components/icons";
import { AnimatePresence } from "framer-motion";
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
import LockBoxes, { type LockBox } from "@/components/vault/LockBoxes";
import { ROW, RowEnd, RowWords } from "@/components/vault/Row";
import ToolSheet, { DO_IT } from "@/app/games/[id]/_live/ToolSheet";
import SetupTable from "./_components/SetupTable";
import { Switch } from "./_components/parts";
import PlayingFor, { ChipsEachStep, type Stakes } from "./_components/PlayingFor";
import { blindsFor, chipCount, USUAL_STACK } from "@/lib/points-night";
import { pointsNightsReady } from "@/lib/points-nights-db";
import { tournamentsReady } from "@/lib/games-db";
import PlayerPickerStep from "./_components/PlayerPickerStep";
import { VenueStep, BlindsStep, TimerStep, BuyInStep } from "./_components/GameConfigSteps";
import TournamentStep, { TOURNAMENT_BOXES, USUAL_TOURNAMENT, type TournamentPart, type TournamentSetup } from "./_components/TournamentStep";
import { encodeTournamentParam, entryPence, levelsForNight } from "@/lib/tournament";
import {
  buildScheduleLevels,
  nextBlinds,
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
  const choices: Stakes[] = ["money", ...(canPlayTournament ? ["tournament" as const] : []), ...(canPlayForPoints ? ["points" as const] : [])];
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
  /** A tap on a face at the table. It's easy to do by accident, so it can be put back where it was. */
  const takeOut = (player: string) => {
    const before = selectedPlayers;
    togglePlayer(player);
    toast(`${player} taken out`, { id: "taken-out", action: { label: "Undo", onClick: () => pickByHand(before) } });
  };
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

  const [open, setOpen] = useState<string | null>(null);
  const where = (mounted ? venue.trim() : "") || venueHere();
  const levelsOfTheirOwn = scheduleMode === "custom";
  const timerWords = !blindTimer ? "No timer" : blindTimer === 60 ? "1 hour" : `${blindTimer} minutes`;
  const blindsWrong = !levelsOfTheirOwn && !(smallBlind > 0 && bigBlind > smallBlind);
  const boxes: LockBox[] = forTournament
    ? [
        ...TOURNAMENT_BOXES.map((b) => ({ id: b.id, label: b.label, value: b.value(cup), fix: b.id === "cost" && cup.state.prizePence === 0 })),
        { id: "venue", label: "Where", value: where },
      ]
    : forPoints
      ? [
          { id: "chips", label: "Chips each", value: chipCount(stack) },
          { id: "timer", label: "They go up every", value: timerWords },
          { id: "venue", label: "Where", value: where },
        ]
      : [
          { id: "buyin", label: "Buy-in", value: defaultBuyIn > 0 ? formatMoney(defaultBuyIn, { short: true }) : "None" },
          { id: "blinds", label: "Blinds start at", value: levelsOfTheirOwn ? "Your levels" : `${formatMoney(smallBlind, { short: true })} / ${formatMoney(bigBlind, { short: true })}`, fix: blindsWrong },
          { id: "timer", label: "They go up every", value: levelsOfTheirOwn ? "Your levels" : timerWords },
          { id: "schedule", label: "How they go up", value: { off: "By hand", step: "Step up", double: "Double", custom: "Your levels" }[scheduleMode], fix: scheduleMode !== "off" && !scheduleLevels },
          { id: "venue", label: "Where", value: where },
          { id: "saved", label: "Saved set-ups", value: mounted && templates.length ? `${templates.length} saved` : "None yet" },
        ];
  const TITLES: Record<string, string> = { players: "Who's playing?", hours: "How long have you got?", venue: "Where are you playing?", blinds: "Starting blinds", timer: "Blind timer", saved: "Saved set-ups" };
  const isTest = testMode && isAdminUser;
  const enough = selectedPlayers.length >= 2;
  const notPlaying = availablePlayers.length - selectedPlayers.length;

  const inside = () => {
    switch (open) {
      case "players":
        return (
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
        );
      case "venue":
        return <VenueStep venue={mounted ? venue : venueHere()} onVenueChange={setVenueState} />;
      case "chips":
        return <ChipsEachStep stack={stack} onStack={setStack} />;
      case "timer":
        return <TimerStep blindTimer={blindTimer} setBlindTimer={setBlindTimer} />;
      case "blinds":
      case "saved":
        return (
          <BlindsStep
            smallBlind={smallBlind}
            bigBlind={bigBlind}
            setSmallBlind={setSmallBlind}
            setBigBlind={setBigBlind}
            blindTimer={blindTimer}
            setBlindTimer={setBlindTimer}
            applyBlindPreset={applyBlindPreset}
            templates={mounted ? templates : []}
            setTemplates={setTemplates}
          />
        );
      case "buyin":
        return <BuyInStep defaultBuyIn={defaultBuyIn} setDefaultBuyIn={setDefaultBuyIn} onHandOut={() => setHandOutSet(loadRememberedChipSet())} />;
      case "schedule":
        return (
          <BlindScheduleEditor
            mode={scheduleMode}
            onMode={changeScheduleMode}
            capBb={scheduleMode === "step" ? stepCapBb : capBb}
            onCapBb={scheduleMode === "step" ? setStepCapBb : setCapBb}
            customLevels={customLevels}
            onCustomLevels={setCustomLevels}
            preview={scheduleMode === "off" ? null : scheduleLevels}
          />
        );
      default:
        return open ? <TournamentStep part={open as TournamentPart} setup={cup} onSetup={setCup} players={selectedPlayers.length} /> : null;
    }
  };

  return (
    <main className="flex-1 flex flex-col md:min-h-0 md:overflow-y-auto bg-[#070909] text-white">
      <div className="mx-auto flex w-full max-w-[520px] flex-1 flex-col">
        <div className="px-5 pt-5">
          <BackLink fallbackHref="/games" fallbackLabel="Games" />
          <h1 className="mt-3 text-[26px] font-bold leading-tight">New game</h1>
        </div>

        <PlayingFor choices={choices} stakes={stakes} onStakes={setStakes} />

        <SetupTable players={selectedPlayers} avatarMap={avatarMap} onTakeOut={takeOut} />

        <div className="px-5 pb-5">
          <button
            type="button"
            onClick={() => setOpen("players")}
            aria-haspopup="dialog"
            className="flex min-h-[62px] w-full items-center gap-3.5 rounded-xl border-[1.5px] border-[#B98A45] bg-black/50 px-3.5 py-2 text-left"
          >
            <Brass name="invite" size={32} />
            <RowWords
              title="Players"
              detail={rsvpNote ?? (!selectedPlayers.length ? "Tap to pick who's playing" : notPlaying ? `${notPlaying} not playing. Tap to change` : "Everybody's in. Tap to change")}
            />
            <ChevronRight size={20} aria-hidden="true" className="shrink-0" />
          </button>
          {shownSetup && forCash && (
            <button type="button" onClick={applyLastSetup} className={ROW}>
              <Brass name="again" size={27} />
              <span className="min-w-0 flex-1" aria-live="polite">
                <RowWords
                  title={lastLoaded ? "Set up like last time" : "Same as last time"}
                  detail={`${shownSetup.players} players, ${formatMoney(shownSetup.sb)}/${formatMoney(shownSetup.bb)}, ${shownSetup.timer} min${shownSetup.buyIn > 0 ? `, ${formatMoney(shownSetup.buyIn, { short: true })} buy-in` : ""}${{ off: "", double: ", blinds double", step: ", blinds step up", custom: ", your own levels" }[shownSetup.schedule]}, ${shownSetup.venue}`}
                />
              </span>
              <RowEnd>{lastLoaded ? <Check size={20} aria-label="Done" /> : "Use it"}</RowEnd>
            </button>
          )}
        </div>

        <LockBoxes label="Settings" boxes={boxes} onOpen={setOpen} />

        {isAdminUser && (
          <div className="px-5 pb-6 pt-2">
            <Switch
              title="Test game"
              words="Try features out. Never counts towards stats, history or settlements, and sends no notifications."
              on={testMode}
              onChange={setTestMode}
            />
          </div>
        )}

        <div className="sticky bottom-0 z-20 mt-auto flex items-center gap-3 bg-[linear-gradient(#07090900,#070909_22px)] px-5 pb-[calc(1rem+env(safe-area-inset-bottom,0px))] pt-7">
          <p className="min-w-0 flex-1 leading-snug">
            <b className="block text-[15px]">
              {!enough
                ? "Pick at least two players"
                : `${selectedPlayers.length} players${forTournament ? `, ${formatMoney((entryPence(cup.state) * selectedPlayers.length) / 100, { short: true })} in` : forCash && defaultBuyIn > 0 ? `, ${formatMoney(defaultBuyIn * selectedPlayers.length, { short: true })} pot` : ""}`}
            </b>
            <span className="line-clamp-2 text-[14px] text-[#C9C4B8]">
              {forTournament
                ? `${formatMoney(entryPence(cup.state) / 100, { short: true })} each, about ${cup.hours} hours, ${where}`
                : forPoints
                  ? `${chipCount(stack)} chips each, ${where}`
                  : `${defaultBuyIn > 0 ? `${formatMoney(defaultBuyIn, { short: true })} each` : "No buy-in yet"}, ${levelsOfTheirOwn ? "your own levels" : `${formatMoney(smallBlind)}/${formatMoney(bigBlind)}`}, ${where}`}
            </span>
          </p>
          <button type="button" onClick={startGame} disabled={!enough} className={`${DO_IT} w-auto! shrink-0 px-6!`}>
            {isTest ? "Start test game" : "Deal them in"}
          </button>
        </div>
      </div>

      <AnimatePresence>
        {open && !handOutSet && (
          <ToolSheet
            key="box"
            title={TITLES[open] ?? boxes.find((b) => b.id === open)?.label ?? ""}
            onClose={() => setOpen(null)}
            dock={
              <button type="button" onClick={() => setOpen(null)} className={DO_IT}>
                Done
              </button>
            }
          >
            <div className="pt-2">{inside()}</div>
          </ToolSheet>
        )}
        {handOutSet && (
          <ChipsToHandOutSheet
            key="chips"
            chipSet={handOutSet}
            onChipSetChange={(set) => {
              rememberChipSet(set);
              setHandOutSet(set);
            }}
            amounts={[defaultBuyIn]}
            players={selectedPlayers.length || 8}
            blinds={{ sb: smallBlind, next: nextBlinds(scheduleLevels ? { levels: scheduleLevels, index: 0 } : undefined, smallBlind, bigBlind) }}
            onClose={() => setHandOutSet(null)}
          />
        )}
      </AnimatePresence>
    </main>
  );
}
