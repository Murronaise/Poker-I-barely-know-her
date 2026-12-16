"use client";

// The player profile. Shared data (games, this player's avatar, who owns the
// account, settlement ticks) arrives as props from the server page, so the
// numbers are in the HTML. Only the personal checks (who is signed in, are
// they the owner / an admin) run in the browser.

import { clearPlayerAvatarsCache } from "@/lib/player-avatars";
import { refreshSharedDataSafely } from "@/lib/refresh-shared-data";
import { useState, useRef, useEffect, useMemo, useCallback } from "react";
import Link from "next/link";
import {
  TrendingUp,
  Target,
  Clock,
  Camera,
  Calendar,
  CircleDollarSign,
  Pizza,
  ArrowRightSquare,
  ChevronRight,
  X,
  Crop,
  Swords,
  Settings,
  Shield,
  Crown,
  BadgeCheck,
  Flame,
  CalendarCheck,
} from "lucide-react";
import {
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  ReferenceLine,
} from "recharts";
import PlayerAvatar from "@/components/PlayerAvatar";
import PlayerTagline from "@/components/PlayerTagline";
import PlayerTaglineEditor from "@/components/PlayerTaglineEditor";
import AvatarCropper from "@/components/AvatarCropper";
import { DEFAULT_CROP, renderCrop, type CropView } from "@/lib/avatar-crop";
import CollapsibleSection from "@/components/CollapsibleSection";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";
import { type HistoricalGame } from "@/lib/historical-games";
import { setGameStoreCache } from "@/lib/game-store";
import { isWin, isLoss } from "@/lib/win-rule";
import { attendanceStreak } from "@/lib/streaks";
import { aliasMapFromPairs, applyAliasesToGames } from "@/lib/player-aliases";
import { getSignedInUser } from "@/lib/supabase/current-user";
import type { SettlementsByGame } from "@/lib/ledger";
import { useIsMounted } from "@/lib/use-hydration";
import { getStoredPlayers, getDeletedGameIds, setAvatarPosition, defaultAvatarPosition } from "@/lib/local-store";
import { lookupIsAdmin } from "@/lib/auth";
import { toast } from "sonner";
import PlayerOutstandingBalance from "@/components/PlayerOutstandingBalance";
import AchievementsGrid from "@/components/AchievementsGrid";
import BackLink from "@/components/BackLink";
import WelcomeCard from "@/components/WelcomeCard";
import ProfileRivals from "@/components/ProfileRivals";
import { formatMoney } from "@/lib/money";
import TrophyCabinet from "@/components/TrophyCabinet";
import { playerTrophies } from "@/lib/seasons";

// Storage bucket rejects anything outside this set, but doing the check
// client-side gives users a fast error message and avoids burning their
// upload quota on a doomed request.
const AVATAR_MAX_BYTES = 4 * 1024 * 1024; // 4 MB
const AVATAR_ALLOWED_TYPES = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/gif",
]);
const AVATAR_ALLOWED_EXTENSIONS = new Set(["jpg", "jpeg", "png", "webp", "gif"]);

type Props = {
  /** Display name derived from the URL slug. */
  playerName: string;
  /** Effective games, newest first, from the server cache. */
  initialGames: HistoricalGame[];
  /** Admin name merges as [alias, canonical] pairs. */
  aliasPairs: [string, string][];
  /** This player's avatar from the database, if they have one. */
  initialAvatarUrl: string | null;
  /** user_id of the account that owns this player name, if any. */
  ownerUserId: string | null;
  /** [game_id, player_key] pairs ticked off as paid. */
  settlementPairs: [string, string][];
  /** When the server rendered this (ISO), so the first client render matches. */
  renderedAt: string;
  /** This player's tagline, if they have one. */
  initialTagline: string | null;
  /** False until the tagline migration is applied: the editor stays hidden. */
  taglinesAvailable: boolean;
};

export default function ProfileClient({
  playerName,
  initialGames,
  aliasPairs,
  initialAvatarUrl,
  ownerUserId,
  settlementPairs,
  renderedAt,
  initialTagline,
  taglinesAvailable,
}: Props) {
  // A picture set in this browser session (upload / preview). Takes priority
  // over the server's avatar.
  const [avatarOverride, setAvatarOverride] = useState<string | null>(null);
  const [isUploading, setIsUploading] = useState(false);
  const isMounted = useIsMounted();
  // A player added locally (when Supabase wasn't available) can still show
  // their saved avatar. Browser-only, so applied after mount.
  const localAvatar = useMemo(() => {
    if (!isMounted) return null;
    const stored = getStoredPlayers().find(
      (p) => p.name.toLowerCase() === playerName.toLowerCase(),
    );
    return stored?.avatarUrl ?? null;
  }, [isMounted, playerName]);
  const avatarUrl = avatarOverride ?? initialAvatarUrl ?? localAvatar;
  const setAvatarUrl = setAvatarOverride;
  // The picture being cropped (a freshly picked file, or the current avatar
  // when reframing). Nothing is uploaded until the player confirms the crop.
  const [cropSrc, setCropSrc] = useState<string | null>(null);
  const [cropView, setCropView] = useState<CropView>(DEFAULT_CROP);
  const [cropReady, setCropReady] = useState(false);
  const [showAvatarMenu, setShowAvatarMenu] = useState(false);
  const [posBump, setPosBump] = useState(0); // forces PlayerAvatar to re-read its framing after a save
  // Starts from the server's tagline; the editor updates it after a save.
  const [tagline, setTagline] = useState<string | null>(initialTagline);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Legacy per-browser "deleted" list (empty for almost everyone), applied
  // only after mount so the first render matches the server.
  const rawGames = useMemo(() => {
    if (!isMounted) return initialGames;
    const localDeleted = getDeletedGameIds();
    return localDeleted.size > 0 ? initialGames.filter((g) => !localDeleted.has(g.id)) : initialGames;
  }, [isMounted, initialGames]);
  const loaded = true;

  // Warm the browser-side games cache (names as written on the night, since
  // money screens read it) so other pages open instantly.
  useEffect(() => {
    setGameStoreCache(rawGames);
  }, [rawGames]);

  // The profile's numbers use the games with name merges applied.
  const games = useMemo(
    () => applyAliasesToGames(rawGames, aliasMapFromPairs(aliasPairs)),
    [rawGames, aliasPairs],
  );

  const settlements = useMemo<SettlementsByGame>(() => {
    const m: SettlementsByGame = new Map();
    for (const [gameId, key] of settlementPairs) {
      if (!m.has(gameId)) m.set(gameId, new Set());
      m.get(gameId)!.add(key);
    }
    return m;
  }, [settlementPairs]);

  // Verified = a registered user owns this player_name. "(You)" = it's the
  // logged-in viewer's own profile. `canEdit` gates the avatar upload + frame
  // controls so randoms can't overwrite someone else's picture (only the
  // owner of the linked account or an admin should be able to change it).
  // `iAmAdmin` separately gates admin-only entry points (e.g. Site Activity).
  const isVerified = Boolean(ownerUserId);
  const [isMine, setIsMine] = useState(false);
  const [canEdit, setCanEdit] = useState(false);
  const [iAmAdmin, setIAmAdmin] = useState(false);

  // Personal checks: whether the viewer owns this profile and whether they
  // are admin (admins keep edit rights for moderation). Uses the SSR-aware
  // browser client so the cookie-stored session is visible.
  useEffect(() => {
    let cancelled = false;
    const check = async () => {
      const sb = createSupabaseBrowserClient();
      const me = await getSignedInUser(sb);
      if (cancelled) return;
      const myId = me?.id ?? null;
      const myEmail = me?.email ?? null;
      const mine = Boolean(ownerUserId && myId && ownerUserId === myId);
      setIsMine(mine);

      // Admin check: the users.is_admin flag on the viewer's own row, read
      // with the signed-in (cookie) client (the plain `supabase` client is
      // anonymous and can't see the users table).
      const admin = await lookupIsAdmin(sb, myEmail);
      if (cancelled) return;
      setCanEdit(mine || admin);
      setIAmAdmin(admin);
    };
    check();
    return () => { cancelled = true; };
  }, [ownerUserId]);

  const handleAvatarClick = () => {
    // Only the owning account (or an admin) can change the picture. We've
    // already hidden the edit affordances when canEdit is false, but this
    // belt-and-braces guard stops the menu from opening if the click reaches
    // the avatar through some other path (keyboard focus, etc.).
    if (!canEdit) return;
    // Always toggle the menu so users can choose between Replace and Adjust.
    // (Previously, with no avatar set we jumped straight to the file picker,
    // which hid the menu entirely once supabase fell back to a placeholder.)
    setShowAvatarMenu((m) => !m);
  };

  // Close avatar menu when clicking outside
  useEffect(() => {
    if (!showAvatarMenu) return;
    const close = () => setShowAvatarMenu(false);
    document.addEventListener("click", close);
    return () => document.removeEventListener("click", close);
  }, [showAvatarMenu]);

  const openCropper = (src: string) => {
    setCropView(DEFAULT_CROP);
    setCropReady(false);
    setCropSrc(src);
  };

  const closeCropper = useCallback(() => {
    setCropSrc((src) => {
      if (src?.startsWith("blob:")) URL.revokeObjectURL(src);
      return null;
    });
  }, []);

  // Close the cropper on Escape (unless a save is in flight)
  useEffect(() => {
    if (!cropSrc || isUploading) return;
    const handler = (e: KeyboardEvent) => {
      if (e.key === "Escape") closeCropper();
    };
    document.addEventListener("keydown", handler);
    return () => document.removeEventListener("keydown", handler);
  }, [cropSrc, isUploading, closeCropper]);

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    // Reset the input so the same file can be re-selected if the upload
    // gets rejected (otherwise onChange won't fire twice in a row).
    e.target.value = "";

    // Validate before we kick off the upload. The bucket should reject the
    // same set of inputs server-side, but failing early avoids a hung
    // "uploading" state.
    if (file.size > AVATAR_MAX_BYTES) {
      toast.error(`Image is too large — keep it under ${Math.round(AVATAR_MAX_BYTES / (1024 * 1024))} MB.`);
      return;
    }
    const ext = file.name.split(".").pop()?.toLowerCase() ?? "";
    const mimeOk = AVATAR_ALLOWED_TYPES.has(file.type);
    const extOk = AVATAR_ALLOWED_EXTENSIONS.has(ext);
    if (!mimeOk || !extOk) {
      toast.error("Avatar must be a JPG, PNG, WEBP, or GIF image.");
      return;
    }

    // Open the crop step first; the upload happens when they confirm it.
    openCropper(URL.createObjectURL(file));
  };

  // Cuts the chosen square out of the picture, uploads that, and saves it.
  // The crop is baked into the stored file, so everyone sees the framing the
  // player chose (not just this browser).
  const handleCropSave = async () => {
    if (!cropSrc || isUploading) return;
    try {
      setIsUploading(true);
      const toUpload = await renderCrop(cropSrc, cropView, "avatar");
      const uploadExt = toUpload.name.split(".").pop()?.toLowerCase() ?? "webp";

      // Use the SSR-aware client so the upload + upsert carry the user's
      // auth cookie. Storage RLS and the players-table policy reject
      // unauthenticated writes, which is what was happening with the plain
      // module client.
      const sb = createSupabaseBrowserClient();
      // The extension comes from our own rendered file, never from the
      // original filename.
      const fileName = `${playerName.replace(/ /g, "-").toLowerCase()}-${Math.random()}.${uploadExt}`;

      const { error: uploadError } = await sb.storage
        .from("avatars")
        .upload(fileName, toUpload, { contentType: toUpload.type });

      if (uploadError) {
        console.error("Error uploading avatar:", uploadError);
        toast.error("Couldn't upload your avatar — please try again.");
        return;
      }

      const { data } = sb.storage.from("avatars").getPublicUrl(fileName);
      const { error: upsertError } = await sb
        .from("players")
        .upsert({ name: playerName, avatar_url: data.publicUrl }, { onConflict: "name" });
      clearPlayerAvatarsCache();
      void refreshSharedDataSafely();
      if (upsertError) {
        console.error("Error saving avatar URL:", upsertError);
        toast.error("Avatar uploaded, but saving it to your profile failed.");
        return;
      }
      // The new file is already framed, so drop any older per-browser framing
      // or it would be applied on top of the crop.
      setAvatarPosition(playerName, defaultAvatarPosition);
      setAvatarUrl(data.publicUrl);
      setPosBump((n) => n + 1);
      closeCropper();
      toast.success("Profile picture updated");
    } catch (error) {
      console.error("Error uploading avatar:", error);
      toast.error("Something went wrong uploading your avatar.");
    } finally {
      setIsUploading(false);
    }
  };

  // Seasons (quarters/years) this player has won. Only finished seasons
  // count; the cabinet hides itself when empty.
  // Same clock as the server until mounted, then the real time.
  const now = useMemo(() => (isMounted ? new Date() : new Date(renderedAt)), [isMounted, renderedAt]);
  const trophies = useMemo(
    () => playerTrophies(games, playerName, now),
    [games, playerName, now],
  );

  // Filter sessions where this player participated and link them to history.
  // `net` here is the *poker* net (cash-out minus buy-in). Food is settled
  // separately via the food-payer (Toby) and never folded into "net".
  const playerSessions = useMemo(() => {
    return games
      .filter((g) => g.players.some((p) => p.name.toLowerCase() === playerName.toLowerCase()))
      .map((g) => {
        const me = g.players.find((p) => p.name.toLowerCase() === playerName.toLowerCase())!;
        return {
          id: g.id,
          date: g.date,
          buyIn: me.buyIn,
          cashOut: me.cashOut,
          food: me.food,
          net: me.cashOut - me.buyIn,
        };
      });
  }, [games, playerName]);

  const { biggestWin, biggestLoss, totalFoodSpend, totalNet, winRatePct, avgBuyIn } = useMemo(() => {
    const sessions = playerSessions;
    const biggestWin = sessions.length > 0 ? Math.max(...sessions.map((s) => s.net)) : 0;
    const biggestLoss = sessions.length > 0 ? Math.min(...sessions.map((s) => s.net)) : 0;
    const totalFoodSpend = sessions.reduce((sum, s) => sum + s.food, 0);
    const totalNet = sessions.reduce((sum, s) => sum + s.net, 0);
    const winsCount = sessions.filter((s) => isWin(s.net)).length;
    const winRatePct = sessions.length > 0 ? Math.round((winsCount / sessions.length) * 100) : 0;
    const avgBuyIn = sessions.length > 0 ? sessions.reduce((sum, s) => sum + s.buyIn, 0) / sessions.length : 0;
    return { biggestWin, biggestLoss, totalFoodSpend, totalNet, winsCount, winRatePct, avgBuyIn };
  }, [playerSessions]);

  const showWelcome = loaded && isMine && playerSessions.length === 0;

  const formatNet = (n: number) =>
    formatMoney(n, { signed: true });

  // Performance chart — running cumulative net across sessions in chronological
  // order (playerSessions is most-recent-first, so reverse for the line).
  const performanceData = useMemo(() => {
    return [...playerSessions].reverse().reduce<{ date: string; profit: number }[]>(
      (acc, s) => {
        const last = acc.length > 0 ? acc[acc.length - 1].profit : 0;
        acc.push({ date: s.date, profit: Number((last + s.net).toFixed(2)) });
        return acc;
      },
      [],
    );
  }, [playerSessions]);

  // Where y=0 sits inside the chart, expressed as a 0..1 offset top-down. Used
  // to split the area + line gradients so segments above zero render green and
  // segments below zero render red. For all-positive data the offset is 1
  // (entire gradient is green); all-negative is 0 (entire gradient is red).
  const { fillZeroOffset, strokeZeroOffset } = useMemo(() => {
    const profits = performanceData.length > 0 ? performanceData.map((d) => d.profit) : [0];
    const dataMax = Math.max(...profits);
    const dataMin = Math.min(...profits);
    const fillTop = Math.max(dataMax, 0);
    const fillBottom = Math.min(dataMin, 0);
    const fillRange = fillTop - fillBottom;
    const fillZeroOffset = fillRange > 0 ? fillTop / fillRange : 1;
    const strokeRange = dataMax - dataMin;
    const strokeZeroOffset =
      strokeRange > 0
        ? Math.max(0, Math.min(1, dataMax / strokeRange))
        : dataMax >= 0
          ? 1
          : 0;
    return { fillZeroOffset, strokeZeroOffset, dataMax, dataMin };
  }, [performanceData]);

  const { streakCount, streakWin, longestWinStreak, longestLossStreak } = useMemo(() => {
    // Current streak, newest night first. A break-even night is neither a win
    // nor a loss, so it breaks a streak (and a streak that starts with one
    // doesn't exist).
    let streakCount = 0;
    let streakWin = true;
    for (const s of playerSessions) {
      const win = isWin(s.net);
      const loss = isLoss(s.net);
      if (!win && !loss) break;
      if (streakCount === 0) {
        streakWin = win;
        streakCount = 1;
      } else if (win === streakWin) {
        streakCount++;
      } else {
        break;
      }
    }

    let longestWinStreak = 0;
    let longestLossStreak = 0;
    let runWin = 0;
    let runLoss = 0;
    for (const s of [...playerSessions].reverse()) {
      runWin = isWin(s.net) ? runWin + 1 : 0;
      runLoss = isLoss(s.net) ? runLoss + 1 : 0;
      if (runWin > longestWinStreak) longestWinStreak = runWin;
      if (runLoss > longestLossStreak) longestLossStreak = runLoss;
    }
    return { streakCount, streakWin, longestWinStreak, longestLossStreak };
  }, [playerSessions]);

  // Small streak lines under the name (roadmap R3). The win streak reuses the
  // current streak above and only shows from 2 wins in a row; the attendance
  // streak comes from the same games and shows only when it's notable.
  const showWinStreak = streakWin && streakCount >= 2;
  const attendance = useMemo(() => attendanceStreak(games, playerName), [games, playerName]);

  // The session that produced biggestWin / biggestLoss (for date stamps).
  const { biggestWinSession, biggestLossSession, firstSession, mostRecentSession } = useMemo(() => {
    const biggestWinSession = playerSessions.find((s) => s.net === biggestWin) ?? null;
    const biggestLossSession = playerSessions.find((s) => s.net === biggestLoss) ?? null;
    const firstSession = playerSessions[playerSessions.length - 1] ?? null;
    const mostRecentSession = playerSessions[0] ?? null;
    return { biggestWinSession, biggestLossSession, firstSession, mostRecentSession };
  }, [playerSessions, biggestWin, biggestLoss]);

  // H2H comparison must use the *same* net definition on both sides — the
  // player's `session.net` is `cashOut - buyIn` (food is settled separately
  // by the food-payer), so the opponent's net needs to drop the food term too.
  // Otherwise an opponent who paid for food looks worse than they really were
  // and the W/L tally is biased.
  const h2hEntries = useMemo(() => {
    const h2h: Record<string, { wins: number; losses: number; draws: number; netVs: number }> = {};
    playerSessions.forEach((session) => {
      const fullGame = games.find((g) => g.id === session.id);
      if (!fullGame) return;
      fullGame.players
        .filter((p) => p.name.toLowerCase() !== playerName.toLowerCase())
        .forEach((opp) => {
          const oppNet = opp.cashOut - opp.buyIn;
          if (!h2h[opp.name]) h2h[opp.name] = { wins: 0, losses: 0, draws: 0, netVs: 0 };
          if (session.net > oppNet) h2h[opp.name].wins++;
          else if (session.net < oppNet) h2h[opp.name].losses++;
          else h2h[opp.name].draws++;
          h2h[opp.name].netVs += session.net - oppNet;
        });
    });
    return Object.entries(h2h)
      .sort((a, b) => (b[1].wins + b[1].losses) - (a[1].wins + a[1].losses))
      .slice(0, 5);
  }, [playerSessions, games, playerName]);

  return (
    <main
      className="rise-in flex-1 md:min-h-0 md:overflow-auto bg-[radial-gradient(circle_at_top,_rgba(57,255,20,0.05)_0%,_rgba(14,17,23,1)_60%)] text-[#FAFAFA] px-4 md:px-6 xl:px-12 py-5"
    >
      <div className="max-w-7xl mx-auto flex flex-col gap-4">
        <BackLink fallbackHref="/players" fallbackLabel="Roster" />

        {/* Profile Header */}
        <div className="flex flex-col md:flex-row gap-5 md:items-center">
          <div
            className={`relative group focus:outline-none focus-visible:ring-2 focus-visible:ring-[#39FF14]/60 rounded-full shrink-0 mx-auto md:mx-0 ${
              canEdit ? "cursor-pointer" : ""
            }`}
            role={canEdit ? "button" : undefined}
            tabIndex={canEdit ? 0 : -1}
            aria-haspopup={canEdit ? "menu" : undefined}
            aria-expanded={canEdit ? showAvatarMenu : undefined}
            aria-label={canEdit ? (avatarUrl ? "Change or reframe profile picture" : "Upload profile picture") : `${playerName}'s profile picture`}
            onClick={canEdit ? handleAvatarClick : undefined}
            onKeyDown={(e) => {
              if (!canEdit) return;
              if (e.key === "Enter" || e.key === " ") {
                e.preventDefault();
                handleAvatarClick();
              }
            }}
          >
            {canEdit && (
              <input
                type="file"
                ref={fileInputRef}
                className="hidden"
                accept="image/*"
                onChange={handleFileChange}
              />
            )}
            <div
              className={`w-28 h-28 md:w-32 md:h-32 rounded-full border-4 shadow-[0_0_30px_rgba(57,255,20,0.2)] overflow-hidden transition-all duration-300 ${
                isUploading
                  ? "border-white/50 animate-pulse"
                  : canEdit
                    ? "border-white/10 group-hover:border-[#39FF14]"
                    : "border-white/10"
              }`}
            >
              <PlayerAvatar
                key={posBump}
                name={playerName}
                avatarUrl={avatarUrl}
                size={128}
                className="w-full h-full"
              />
            </div>
            {canEdit && (
              <div className="absolute inset-0 bg-black/60 rounded-full flex flex-col items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity">
                <Camera className="text-white mb-1" size={20} />
                <span className="text-xs font-bold tracking-widest uppercase text-white">
                  {avatarUrl ? "Edit" : "Upload"}
                </span>
              </div>
            )}
            {/* Options menu — drops BELOW the avatar so it never lands above
                the top of the viewport. */}
            {canEdit && showAvatarMenu && (
              <div
                className="absolute top-full left-0 mt-3 bg-[#0E1117] border border-white/15 rounded-2xl shadow-[0_0_30px_rgba(0,0,0,0.6)] z-30 overflow-hidden min-w-[200px]"
                onClick={(e) => e.stopPropagation()}
              >
                <button
                  type="button"
                  onClick={() => { setShowAvatarMenu(false); fileInputRef.current?.click(); }}
                  className="w-full flex items-center gap-3 px-4 py-3 text-base font-semibold text-white/80 hover:text-white hover:bg-white/5 transition-colors text-left"
                >
                  <Camera size={15} className="text-[#39FF14]" />
                  {avatarUrl ? "Replace Image" : "Upload Image"}
                </button>
                <div className="border-t border-white/5" />
                <button
                  type="button"
                  disabled={!avatarUrl}
                  onClick={() => { setShowAvatarMenu(false); if (avatarUrl) openCropper(avatarUrl); }}
                  className="w-full flex items-center gap-3 px-4 py-3 text-base font-semibold text-white/80 hover:text-white hover:bg-white/5 transition-colors text-left disabled:text-white/25 disabled:cursor-not-allowed disabled:hover:bg-transparent"
                >
                  <Crop size={15} className="text-cyan-400" /> Reposition / Crop
                </button>
              </div>
            )}
          </div>

          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <h1 className="text-2xl md:text-4xl font-black tracking-tight leading-none">
                {playerName}
              </h1>
              {isVerified && (
                <span
                  className="inline-flex items-center gap-1 text-xs font-black tracking-widest uppercase text-[#39FF14] bg-[#39FF14]/10 border border-[#39FF14]/30 rounded px-1.5 py-0.5"
                  title="Linked to a registered account"
                >
                  <BadgeCheck size={10} />
                  Verified
                </span>
              )}
              {isMine && (
                <span className="inline-flex items-center text-xs font-black tracking-widest uppercase text-cyan-400 bg-cyan-400/10 border border-cyan-400/30 rounded px-1.5 py-0.5">
                  You
                </span>
              )}
            </div>
            <PlayerTagline text={tagline} className="text-sm md:text-base" />
            <div className="flex items-center gap-2 text-white/50 text-base mt-2 font-semibold">
              <Calendar size={13} className="text-[#39FF14]/70" />
              <span>{loaded ? playerSessions.length : "…"} {loaded && playerSessions.length === 1 ? "session" : "sessions"} tracked</span>
            </div>
            {(showWinStreak || attendance) && (
              <div className="flex flex-wrap items-center gap-x-4 gap-y-1 mt-1.5 text-sm font-semibold">
                {showWinStreak && (
                  <span className="inline-flex items-center gap-1.5 text-[#39FF14]">
                    <Flame size={13} aria-hidden="true" />
                    {streakCount}-game win streak
                  </span>
                )}
                {attendance && (
                  <span className="inline-flex items-center gap-1.5 text-cyan-400">
                    <CalendarCheck size={13} aria-hidden="true" />
                    Hasn&apos;t missed a game night in {attendance.weeks} weeks
                  </span>
                )}
              </div>
            )}
            {canEdit && taglinesAvailable && (
              <PlayerTaglineEditor playerName={playerName} tagline={tagline} onSaved={setTagline} />
            )}
            {canEdit && (
              <div className="mt-3 flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={(e) => { e.stopPropagation(); handleAvatarClick(); }}
                  className="inline-flex items-center gap-2 min-h-11 text-xs font-bold tracking-widest uppercase px-4 py-2.5 rounded-lg bg-white/5 hover:bg-white/10 border border-white/10 hover:border-[#39FF14]/40 text-white/70 hover:text-[#39FF14] transition-colors"
                >
                  <Camera size={14} aria-hidden="true" /> {avatarUrl ? "Change Picture" : "Upload Picture"}
                </button>
                {isMine && (
                  <Link
                    href="/account"
                    className="inline-flex items-center gap-2 min-h-11 text-xs font-bold tracking-widest uppercase px-4 py-2.5 rounded-lg bg-white/5 hover:bg-white/10 border border-white/10 hover:border-cyan-400/40 text-white/70 hover:text-cyan-400 transition-colors"
                  >
                    <Settings size={14} aria-hidden="true" /> Account Settings
                  </Link>
                )}
                {isMine && iAmAdmin && (
                  <Link
                    href="/admin"
                    className="inline-flex items-center gap-2 min-h-11 text-xs font-bold tracking-widest uppercase px-4 py-2.5 rounded-lg bg-white/5 hover:bg-white/10 border border-white/10 hover:border-cyan-400/40 text-white/70 hover:text-cyan-400 transition-colors"
                    title="Admin only — game setup, site activity, merges and restores"
                  >
                    <Shield size={14} aria-hidden="true" /> Admin Tools
                  </Link>
                )}
              </div>
            )}
          </div>

        </div>

        {/* First-run state: the signed-in owner of an empty profile gets a
            welcome instead of a wall of zeros and an empty chart. */}
        {showWelcome && <WelcomeCard playerName={playerName} rsvpHref="/account#next-game" />}

        {/* Key Metrics Grid */}
        {!showWelcome && (
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
          {[
            { icon: TrendingUp, label: "Profit", value: formatNet(totalNet), color: totalNet >= 0 ? "text-[#39FF14]" : "text-red-400" },
            { icon: Target, label: "Win Rate", value: `${winRatePct}%`, color: "text-cyan-400" },
            { icon: Clock, label: "Sessions", value: String(playerSessions.length), color: "text-yellow-400" },
            { icon: CircleDollarSign, label: "Avg Buy-In", value: formatMoney(avgBuyIn), color: "text-emerald-400" },
          ].map((m) => (
            // Container query on the card itself: when the card is narrow
            // (2-up on phones, 4-up between md and lg) the icon tucks in
            // beside the label so the value gets the full card width;
            // wide cards keep the original icon-box-left layout. Values
            // never ellipsize ("+£2…" was hiding the actual number).
            <div
              key={m.label}
              className="@container bg-white/5 backdrop-blur-xl border border-white/10 rounded-2xl p-3 sm:p-4 flex items-center gap-3 hover:border-white/20 transition-colors"
            >
              <div className="hidden @min-[11rem]:block p-2.5 rounded-xl bg-black/30 border border-white/5 shrink-0">
                <m.icon className={m.color} size={18} aria-hidden="true" />
              </div>
              <div className="min-w-0 flex-1">
                <p className="flex items-center gap-1.5 text-xs font-bold tracking-widest uppercase text-white/40">
                  <m.icon className={`${m.color} shrink-0 @min-[11rem]:hidden`} size={12} aria-hidden="true" />
                  <span className="min-w-0">{m.label}</span>
                </p>
                {loaded ? (
                  <p className="text-[clamp(1.125rem,6vw,1.5rem)] @min-[11rem]:text-2xl font-black text-white tabular-nums whitespace-nowrap leading-tight mt-0.5">
                    {m.value}
                  </p>
                ) : (
                  <span className="mt-1 block h-7 w-20 rounded bg-white/10 animate-pulse" />
                )}
              </div>
            </div>
          ))}
        </div>
        )}

        {/* Extended stats — biggest win/loss, streak, food */}
        {playerSessions.length > 0 && (
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
            {[
              { label: "Best Session", value: formatMoney(biggestWin, { signed: true }), color: "text-[#39FF14]", show: biggestWin > 0 },
              { label: "Worst Session", value: formatMoney(biggestLoss, { signed: true }), color: "text-red-400", show: biggestLoss < 0 },
              { label: streakWin ? "Win Streak" : "Loss Streak", value: `${streakCount}`, sub: streakWin ? "in a row" : "in a row", color: streakWin ? "text-[#39FF14]" : "text-red-400", show: streakCount > 0 },
              { label: "Food Spend", value: formatMoney(totalFoodSpend), color: "text-yellow-400", show: totalFoodSpend > 0 },
            ].filter((s) => s.show).map((s) => (
              <div key={s.label} className="bg-white/5 backdrop-blur-xl border border-white/10 rounded-xl p-3 flex flex-col gap-0.5">
                <p className="text-xs font-bold tracking-widest uppercase text-white/40">{s.label}</p>
                <p className={`text-xl font-black tabular-nums ${s.color}`}>{s.value}</p>
                {s.sub && <p className="text-xs text-white/50">{s.sub}</p>}
              </div>
            ))}
          </div>
        )}

        {/* Running balance tile — only renders for non-admin players with an
            actual outstanding balance. Self-suppresses for the admin and
            for genuinely-clean accounts. */}
        <PlayerOutstandingBalance playerName={playerName} games={rawGames} settlements={settlements} />

        {/* Lifetime Performance Chart — collapsible. Stroke + fill flip red
            when the player's cumulative net is below £0 so the colour matches
            the financial reality (green-on-loss was misleading). */}
        {!showWelcome && playerSessions.length === 1 && (
          <p className="rounded-2xl border border-white/10 bg-white/5 px-5 py-4 text-sm text-white/50">
            The profit chart appears after a second night.
          </p>
        )}
        {!showWelcome && playerSessions.length !== 1 && (
        <CollapsibleSection
          title="Lifetime Performance"
          collapseUnderHeight={900}
          icon={
            <TrendingUp
              className={totalNet < 0 ? "text-red-400" : "text-[#39FF14]"}
              size={18}
            />
          }
        >
          <div className="h-[260px]">
            {isMounted ? (
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart
                  data={performanceData}
                  margin={{ top: 12, right: 16, bottom: 0, left: 0 }}
                >
                  <defs>
                    {/* Fill gradient: green above the zero crossing, red
                        below. Each side fades to transparent toward the zero
                        line so the band closest to £0 stays subtle. */}
                    <linearGradient id="splitProfitFill" x1="0" y1="0" x2="0" y2="1">
                      <stop offset={0} stopColor="#39FF14" stopOpacity={0.4} />
                      <stop offset={fillZeroOffset} stopColor="#39FF14" stopOpacity={0} />
                      <stop offset={fillZeroOffset} stopColor="#ef4444" stopOpacity={0} />
                      <stop offset={1} stopColor="#ef4444" stopOpacity={0.4} />
                    </linearGradient>
                    {/* Stroke gradient: hard switch from green to red exactly
                        at the zero crossing so the line itself shows the sign. */}
                    <linearGradient id="splitProfitStroke" x1="0" y1="0" x2="0" y2="1">
                      <stop offset={0} stopColor="#39FF14" />
                      <stop offset={strokeZeroOffset} stopColor="#39FF14" />
                      <stop offset={strokeZeroOffset} stopColor="#ef4444" />
                      <stop offset={1} stopColor="#ef4444" />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="#ffffff10" vertical={false} />
                  <XAxis
                    dataKey="date"
                    stroke="#ffffff40"
                    tick={{ fill: "#ffffff80", fontSize: 14 }}
                    axisLine={false}
                    tickLine={false}
                    dy={10}
                    // Keeps the last date's label inside the chart: it's
                    // centred on the final point, so half of it sticks out.
                    padding={{ right: 28 }}
                    // Show only the first and last session date so the axis
                    // stays clean regardless of how many sessions a player has
                    // (matches Jake's 2-session look for everyone).
                    ticks={
                      performanceData.length > 1
                        ? [
                            performanceData[0].date,
                            performanceData[performanceData.length - 1].date,
                          ]
                        : undefined
                    }
                    interval={0}
                  />
                  <YAxis
                    stroke="#ffffff40"
                    tick={{ fill: "#ffffff80", fontSize: 14 }}
                    tickFormatter={(val) =>
                      val < 0 ? `−£${Math.abs(val)}` : `£${val}`
                    }
                    axisLine={false}
                    tickLine={false}
                    dx={-10}
                    // Pad the domain by ~10% of the range so the line never
                    // hugs the chart edges; for all-negative data this also
                    // pulls £0 down off the very top so the line breathes.
                    domain={[
                      (dataMin: number) =>
                        Math.floor(Math.min(dataMin, 0) - Math.max(Math.abs(dataMin) * 0.1, 5)),
                      (dataMax: number) =>
                        Math.ceil(Math.max(dataMax, 0) + Math.max(Math.abs(dataMax) * 0.1, 5)),
                    ]}
                  />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: "rgba(14,17,23,0.95)",
                      border: "1px solid rgba(255,255,255,0.15)",
                      borderRadius: "12px",
                      backdropFilter: "blur(8px)",
                      color: "#FAFAFA",
                    }}
                    labelStyle={{ color: "#FAFAFA", fontWeight: 700 }}
                    formatter={(value) => {
                      const n = Number(value);
                      const label = n < 0 ? "Cumulative Loss" : "Cumulative Profit";
                      return [
                        <span
                          key="v"
                          style={{ color: n < 0 ? "#fca5a5" : "#39FF14", fontWeight: 700 }}
                        >
                          {formatMoney(n, { signed: true })}
                        </span>,
                        label,
                      ];
                    }}
                  />
                  {/* Anchor zero so the eye can read profit vs loss at a glance. */}
                  <ReferenceLine
                    y={0}
                    stroke="rgba(255,255,255,0.25)"
                    strokeDasharray="2 4"
                  />
                  <Area
                    type="monotone"
                    dataKey="profit"
                    stroke="url(#splitProfitStroke)"
                    strokeWidth={3}
                    fillOpacity={1}
                    fill="url(#splitProfitFill)"
                  />
                </AreaChart>
              </ResponsiveContainer>
            ) : (
              <div className="w-full h-full flex items-center justify-center text-white/50 font-bold">
                LOADING...
              </div>
            )}
          </div>
        </CollapsibleSection>
        )}

        {/* Achievements grid — always renders so locked badges encourage
            new accounts to keep playing. */}
        {playerSessions.length > 0 && <AchievementsGrid playerName={playerName} games={games} />}

        <TrophyCabinet trophies={trophies} />

        {/* Personal Bests — derived from playerSessions. Self-suppresses
            for accounts with no history so a brand-new signup doesn't see
            a wall of "—". */}
        {playerSessions.length > 0 && (
          <section className="bg-white/5 backdrop-blur-xl border border-white/10 rounded-2xl p-4 md:p-5 mb-4">
            <div className="flex items-center gap-2 mb-3">
              <div className="p-1.5 rounded-lg bg-yellow-400/10 border border-yellow-400/30 shrink-0">
                <Crown size={14} className="text-yellow-400" />
              </div>
              <h2 className="text-sm md:text-base font-black tracking-widest uppercase">
                Personal Bests
              </h2>
            </div>
            <div className="grid grid-cols-2 md:grid-cols-3 gap-2 md:gap-3">
              <div className="bg-black/30 border border-white/5 rounded-lg p-3">
                <p className="text-xs font-bold tracking-widest uppercase text-white/40">Biggest win</p>
                <p className="text-lg md:text-xl font-black text-[#39FF14] tabular-nums">
                  {biggestWin > 0 ? formatNet(biggestWin) : "—"}
                </p>
                {biggestWinSession && biggestWin > 0 && (
                  <p className="text-xs text-white/50 truncate" title={biggestWinSession.date}>
                    {biggestWinSession.date}
                  </p>
                )}
              </div>
              <div className="bg-black/30 border border-white/5 rounded-lg p-3">
                <p className="text-xs font-bold tracking-widest uppercase text-white/40">Biggest loss</p>
                <p className="text-lg md:text-xl font-black text-red-400 tabular-nums">
                  {biggestLoss < 0 ? formatNet(biggestLoss) : "—"}
                </p>
                {biggestLossSession && biggestLoss < 0 && (
                  <p className="text-xs text-white/50 truncate" title={biggestLossSession.date}>
                    {biggestLossSession.date}
                  </p>
                )}
              </div>
              <div className="bg-black/30 border border-white/5 rounded-lg p-3">
                <p className="text-xs font-bold tracking-widest uppercase text-white/40">Longest win streak</p>
                <p className="text-lg md:text-xl font-black text-[#39FF14] tabular-nums">
                  {longestWinStreak}{" "}
                  <span className="text-xs font-bold text-white/40 uppercase tracking-widest">
                    session{longestWinStreak === 1 ? "" : "s"}
                  </span>
                </p>
              </div>
              <div className="bg-black/30 border border-white/5 rounded-lg p-3">
                <p className="text-xs font-bold tracking-widest uppercase text-white/40">Longest losing streak</p>
                <p className="text-lg md:text-xl font-black text-red-400 tabular-nums">
                  {longestLossStreak}{" "}
                  <span className="text-xs font-bold text-white/40 uppercase tracking-widest">
                    session{longestLossStreak === 1 ? "" : "s"}
                  </span>
                </p>
              </div>
              <div className="bg-black/30 border border-white/5 rounded-lg p-3">
                <p className="text-xs font-bold tracking-widest uppercase text-white/40">Debut</p>
                <p className="text-base md:text-lg font-black text-white tabular-nums leading-tight break-words">
                  {firstSession?.date ?? "—"}
                </p>
              </div>
              <div className="bg-black/30 border border-white/5 rounded-lg p-3">
                <p className="text-xs font-bold tracking-widest uppercase text-white/40">Most recent</p>
                <p className="text-base md:text-lg font-black text-white tabular-nums leading-tight break-words">
                  {mostRecentSession?.date ?? "—"}
                </p>
              </div>
            </div>
          </section>
        )}

        {/* Recent Sessions — collapsible, links to history */}
        <CollapsibleSection
          title="Recent Sessions"
          icon={<Calendar className="text-[#39FF14]" size={18} />}
          rightSlot={
            <Link
              href="/games"
              onClick={(e) => e.stopPropagation()}
              className="whitespace-nowrap text-xs font-bold tracking-widest uppercase text-white/50 hover:text-[#39FF14] transition-colors"
            >
              <span className="hidden sm:inline">View </span>All →
            </Link>
          }
          collapseUnderHeight={900}
        >
          {playerSessions.length === 0 ? (
            <div className="py-8 text-center text-white/50 text-xs font-bold tracking-widest uppercase">
              No tracked sessions yet
            </div>
          ) : (
            <div className="divide-y divide-white/5">
              <div className="hidden md:grid grid-cols-12 gap-3 px-2 py-2 text-xs font-bold uppercase tracking-widest text-white/50">
                <div className="col-span-3">Date</div>
                <div className="col-span-2 text-right">Buy-in</div>
                <div className="col-span-2 text-right">Cash Out</div>
                <div className="col-span-2 text-right">Food</div>
                <div className="col-span-3 text-right">Profit</div>
              </div>
              {playerSessions.map((s) => {
                const positive = s.net >= 0;
                return (
                  <Link
                    key={s.id}
                    href={`/games/history/${s.id}`}
                    className="grid grid-cols-2 md:grid-cols-12 gap-3 px-2 py-3 items-center hover:bg-white/5 transition-colors group rounded-lg"
                  >
                    <div className="md:col-span-3 flex items-center gap-3 min-w-0">
                      <div className="w-8 h-8 rounded-md bg-white/5 border border-white/10 flex items-center justify-center text-white/40 shrink-0">
                        <Calendar size={12} />
                      </div>
                      <span className="font-bold text-base text-white/90 truncate">{s.date}</span>
                    </div>
                    <div className="md:col-span-2 flex md:block items-center gap-2 md:text-right">
                      <CircleDollarSign size={11} className="md:hidden text-[#39FF14]/60" />
                      <span className="text-base font-bold text-white/70">{formatMoney(s.buyIn)}</span>
                    </div>
                    <div className="md:col-span-2 flex md:block items-center gap-2 md:text-right">
                      <ArrowRightSquare size={11} className="md:hidden text-red-400/60" />
                      <span className="text-base font-bold text-white/70">{formatMoney(s.cashOut)}</span>
                    </div>
                    <div className="md:col-span-2 flex md:block items-center gap-2 md:text-right">
                      <Pizza size={11} className="md:hidden text-yellow-400/60" />
                      <span className="text-base font-bold text-white/70">{formatMoney(s.food)}</span>
                    </div>
                    <div className="col-span-2 md:col-span-3 text-right flex items-center justify-end gap-1">
                      <span
                        className={`text-lg font-black ${
                          positive ? "text-[#39FF14]" : "text-red-400"
                        }`}
                      >
                        {formatMoney(s.net, { signed: true })}
                      </span>
                      <ChevronRight
                        size={14}
                        className="text-white/20 group-hover:text-[#39FF14] transition-colors"
                      />
                    </div>
                  </Link>
                );
              })}
            </div>
          )}
        </CollapsibleSection>
        {/* Rivals — best opponent / nemesis, links to /rivals */}
        {playerSessions.length > 0 && <ProfileRivals playerName={playerName} games={games} />}

        {/* Head-to-Head */}
        {h2hEntries.length > 0 && (
          <CollapsibleSection
            title="Head-to-Head"
            icon={<Swords className="text-[#39FF14]" size={18} />}
            collapseUnderHeight={900}
          >
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {h2hEntries.map(([opponent, record]) => {
                const total = record.wins + record.losses + record.draws;
                const winPct = total > 0 ? Math.round((record.wins / total) * 100) : 0;
                const isAhead = record.wins > record.losses;
                return (
                  <Link
                    key={opponent}
                    href={`/profile/${encodeURIComponent(opponent.toLowerCase().replace(/ /g, "-"))}`}
                    className="flex items-center gap-3 bg-black/20 hover:bg-white/5 border border-white/5 hover:border-[#39FF14]/20 rounded-xl p-3 transition-all group"
                  >
                    <PlayerAvatar name={opponent} size={52} className="rounded-full border border-white/10 group-hover:border-[#39FF14]/40 transition-colors shrink-0" />
                    <div className="flex-1 min-w-0">
                      <p className="text-base font-bold text-white/90 truncate">{opponent}</p>
                      <p className="text-sm text-white/40">
                        <span className="text-[#39FF14] font-bold">{record.wins}W</span>
                        {" · "}
                        <span className="text-red-400 font-bold">{record.losses}L</span>
                        {record.draws > 0 && <span className="text-white/50 font-bold"> · {record.draws}D</span>}
                      </p>
                      <p className={`text-xs font-bold tabular-nums mt-1 ${record.netVs >= 0 ? "text-[#39FF14]/80" : "text-red-400/80"}`}>
                        you&apos;re {formatMoney(record.netVs, { signed: true })}
                      </p>
                    </div>
                    <div className="text-right shrink-0">
                      <p className={`text-lg font-black tabular-nums ${isAhead ? "text-[#39FF14]" : "text-red-400"}`}>{winPct}%</p>
                      <p className="text-xs text-white/50 uppercase tracking-widest font-bold">win rate</p>
                    </div>
                  </Link>
                );
              })}
            </div>
          </CollapsibleSection>
        )}
      </div>

      {/* Crop dialog. The stage is capped to the viewport so it never
          overflows on a 375px phone. */}
      {cropSrc && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Crop profile picture"
          className="fixed inset-0 z-[100] bg-black/80 backdrop-blur-md flex items-center justify-center p-3 sm:p-6"
          onClick={() => { if (!isUploading) closeCropper(); }}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-[#0E1117]/95 border border-white/10 rounded-3xl p-4 sm:p-6 w-full max-w-[min(92vw,22rem)] max-h-[92dvh] overflow-y-auto relative shadow-[0_0_40px_rgba(57,255,20,0.12)]"
          >
            <button
              onClick={closeCropper}
              disabled={isUploading}
              className="absolute top-2 right-2 inline-flex items-center justify-center w-11 h-11 text-white/50 hover:text-white disabled:opacity-40"
              aria-label="Cancel and close crop dialog"
            >
              <X size={20} />
            </button>
            <h3 className="text-xl font-black tracking-tight uppercase mb-1 pr-10">
              Crop Picture
            </h3>
            <p className="text-sm text-white/50 mb-4">
              Line your face up inside the circle — that&apos;s exactly what everyone will see.
            </p>
            <AvatarCropper
              src={cropSrc}
              size={Math.min(240, typeof window !== "undefined" ? window.innerWidth - 96 : 240)}
              view={cropView}
              onViewChange={setCropView}
              onLoadState={(ok) => {
                setCropReady(ok);
                if (!ok) toast.error("Couldn't open that picture. Try a different one.");
              }}
            />
            <div className="grid grid-cols-2 gap-3 mt-5">
              <button
                type="button"
                onClick={closeCropper}
                disabled={isUploading}
                className="px-3 py-3 rounded-xl text-sm font-bold tracking-widest uppercase bg-white/5 hover:bg-white/10 border border-white/10 text-white/70 hover:text-white transition-colors disabled:opacity-40"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleCropSave}
                disabled={isUploading || !cropReady}
                className="px-3 py-3 rounded-xl text-sm font-black tracking-widest uppercase bg-[#39FF14] text-black hover:shadow-[0_0_20px_rgba(57,255,20,0.4)] transition-shadow disabled:opacity-40 disabled:hover:shadow-none"
              >
                {isUploading ? <span className="animate-pulse">Saving…</span> : "Save"}
              </button>
            </div>
          </div>
        </div>
      )}
    </main>
  );
}
