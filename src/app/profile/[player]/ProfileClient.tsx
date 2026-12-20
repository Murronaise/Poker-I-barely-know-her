"use client";

// The player profile. Shared data (games, this player's avatar, who owns the
// account, settlement ticks) arrives as props from the server page, so the
// numbers are in the HTML. Only the personal checks (who is signed in, are
// they the owner / an admin) run in the browser.

import { clearPlayerAvatarsCache } from "@/lib/player-avatars";
import { refreshSharedDataSafely } from "@/lib/refresh-shared-data";
import { useState, useRef, useEffect, useMemo, useCallback, type ReactNode, type CSSProperties } from "react";
import Link from "next/link";
import RankMedal from "@/components/RankMedal";
import {
  Camera,
  Calendar,
  PoundSterling,
  Pizza,
  Trophy,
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
  Spade,
  Target,
} from "lucide-react";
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
import NightBars from "@/components/NightBars";
import StatTile from "@/components/StatTile";
import { computeLeaderboardCategories } from "@/lib/leaderboard-data";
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
  /** players.name -> avatar_url for every player with a picture, for
   *  rendering OTHER players' avatars (e.g. the Rivals card). */
  avatarMap: Record<string, string>;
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
  avatarMap,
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

  const { biggestWin, biggestLoss, totalFoodSpend, totalNet, winsCount, winRatePct, avgBuyIn } = useMemo(() => {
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

  // Where they sit on the Money Printer board, for the player card.
  const allTimeRank = useMemo(
    () =>
      computeLeaderboardCategories(games)["overall-leader"]?.rows.find(
        (r) => r.player.toLowerCase() === playerName.toLowerCase(),
      )?.rank ?? null,
    [games, playerName],
  );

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

        {/* Card front. The foil border is a gradient behind the card; no
            overflow-hidden on the card itself, so the photo menu can drop
            outside it (the sheen has its own clipped layer). Raised above
            the later sections so that menu paints over them. */}
        <Reveal i={0} className="relative z-10">
        <div className="rounded-3xl p-[1.5px] bg-[linear-gradient(135deg,#39FF14,rgba(34,211,238,0.35)_40%,rgba(255,255,255,0.1)_60%,rgba(250,204,21,0.55))] shadow-[0_0_40px_rgba(57,255,20,0.08)]">
        <div className="relative rounded-[22.5px] bg-[linear-gradient(160deg,#16241c,#10141b_60%)] p-4 md:p-6">
          {/* Holographic sheen + fine card texture */}
          <div aria-hidden="true" className="pointer-events-none absolute inset-0 rounded-[22.5px] overflow-hidden">
            <div className="absolute -inset-y-10 -left-1/3 w-2/3 rotate-12 bg-[linear-gradient(90deg,transparent,rgba(34,211,238,0.07),rgba(57,255,20,0.06),rgba(250,204,21,0.05),transparent)] blur-xl" />
            <div className="absolute inset-0 opacity-[0.35] bg-[repeating-linear-gradient(135deg,rgba(255,255,255,0.025)_0_1px,transparent_1px_7px)]" />
          </div>
          {/* Corner flourishes */}
          <CardCorner className="top-2 left-2" />
          <CardCorner className="top-2 right-2 rotate-90" />
          <CardCorner className="bottom-2 right-2 rotate-180" />
          <CardCorner className="bottom-2 left-2 -rotate-90" />

          {/* Card strip: series label on the left, credentials on the right */}
          <div className="relative flex items-center justify-between gap-2 mb-3 md:mb-4 pl-2 pr-1">
            <span className="inline-flex items-center gap-1.5 text-[10px] md:text-xs font-black tracking-[0.22em] uppercase text-white/40">
              <Spade size={11} className="text-[#39FF14]/70" aria-hidden="true" />
              Player card
            </span>
            {(isVerified || isMine) && (
              <div className="flex items-center gap-1.5">
                {isVerified && (
                  <span
                    className="inline-flex items-center gap-1 text-[10px] md:text-xs font-black tracking-widest uppercase text-[#39FF14] bg-[#39FF14]/10 border border-[#39FF14]/30 rounded-full px-2 py-0.5 shadow-[0_0_10px_rgba(57,255,20,0.15)]"
                    title="Linked to a registered account"
                  >
                    <BadgeCheck size={11} />
                    Verified
                  </span>
                )}
                {isMine && (
                  <span className="inline-flex items-center text-[10px] md:text-xs font-black tracking-widest uppercase text-cyan-400 bg-cyan-400/10 border border-cyan-400/30 rounded-full px-2 py-0.5">
                    You
                  </span>
                )}
              </div>
            )}
          </div>

        <div className="relative flex gap-3.5 md:gap-6 items-center">
          <div
            className={`relative group focus:outline-none focus-visible:ring-2 focus-visible:ring-[#39FF14]/60 rounded-full shrink-0 ${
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
            {/* Glowing foil ring around the portrait */}
            <div
              className={`rounded-full p-[3px] bg-[conic-gradient(from_200deg,#39FF14,#22d3ee,rgba(255,255,255,0.15),#facc15,#39FF14)] shadow-[0_0_28px_rgba(57,255,20,0.25)] transition-all duration-300 ${
                isUploading ? "animate-pulse" : canEdit ? "group-hover:shadow-[0_0_34px_rgba(57,255,20,0.5)]" : ""
              }`}
            >
              <div
                className={`w-[84px] h-[84px] md:w-32 md:h-32 rounded-full border-[3px] border-[#10141b] overflow-hidden transition-all duration-300 ${
                  isUploading ? "opacity-70" : ""
                }`}
              >
                {/* Two exact sizes, not one responsive box: PlayerAvatar renders
                    at a literal pixel size via inline style (className can't
                    override that), so a single instance here would mismatch
                    this wrapper's responsive width and clip off-center. */}
                <PlayerAvatar key={posBump} name={playerName} avatarUrl={avatarUrl} size={84} className="md:hidden" />
                <PlayerAvatar key={`${posBump}-md`} name={playerName} avatarUrl={avatarUrl} size={128} className="hidden md:block" />
              </div>
            </div>
            {allTimeRank && (
              <span className="absolute -bottom-1 -right-1 rounded-full ring-[3px] ring-[#121a17]">
                <RankMedal rank={allTimeRank} size={30} />
              </span>
            )}
            {canEdit && (
              <div className="absolute inset-[3px] bg-black/60 rounded-full flex flex-col items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity">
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
            <h1 className="text-2xl md:text-4xl font-black tracking-tight leading-none break-words">
              {playerName}
            </h1>
            <PlayerTagline text={tagline} className="text-sm md:text-base" />
            {!showWelcome && (
              loaded ? (
                <p className={`mt-1.5 text-[clamp(1.75rem,9vw,2.25rem)] font-black leading-none tabular-nums whitespace-nowrap ${totalNet >= 0 ? "text-[#39FF14] drop-shadow-[0_0_14px_rgba(57,255,20,0.45)]" : "text-red-400 drop-shadow-[0_0_14px_rgba(248,113,113,0.4)]"}`}>
                  <span className="sr-only">Lifetime profit </span>
                  {formatNet(totalNet)}
                </p>
              ) : (
                <span className="mt-1 block h-8 w-32 rounded bg-white/10 animate-pulse" />
              )
            )}
            {!showWelcome && loaded && (
              <p aria-hidden="true" className="mt-0.5 text-[10px] font-black tracking-[0.22em] uppercase text-white/35">
                Lifetime
              </p>
            )}
          </div>
        </div>

            {(allTimeRank || showWinStreak || attendance) && (
              <div className="relative flex flex-wrap items-center gap-1.5 mt-3 text-[11px] md:text-xs font-black uppercase tracking-wide">
                {allTimeRank && (
                  <span className="inline-flex items-center gap-1 rounded-full border border-yellow-400/35 bg-yellow-400/10 px-2.5 py-1 text-yellow-400">
                    <Crown size={12} aria-hidden="true" />
                    #{allTimeRank} all time
                  </span>
                )}
                {showWinStreak && (
                  <span className="inline-flex items-center gap-1 rounded-full border border-[#39FF14]/30 bg-[#39FF14]/10 px-2.5 py-1 text-[#39FF14]">
                    <Flame size={12} aria-hidden="true" />
                    {streakCount}-game win streak
                  </span>
                )}
                {attendance && (
                  <span className="inline-flex items-center gap-1 rounded-full border border-cyan-400/30 bg-cyan-400/10 px-2.5 py-1 text-cyan-400">
                    <CalendarCheck size={12} aria-hidden="true" className="shrink-0" />
                    Hasn&apos;t missed a game night in {attendance.weeks} weeks
                  </span>
                )}
              </div>
            )}

          {canEdit && taglinesAvailable && (
            <div className="relative">
              <PlayerTaglineEditor playerName={playerName} tagline={tagline} onSaved={setTagline} />
            </div>
          )}
          {canEdit && (
            <div className="relative mt-3 flex flex-wrap items-center gap-2">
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

        {!showWelcome && (
          <div className="relative mt-4">
            {/* Stat-sheet divider */}
            <div aria-hidden="true" className="flex items-center gap-2 mb-2.5">
              <span className="h-px flex-1 bg-[repeating-linear-gradient(90deg,rgba(255,255,255,0.18)_0_4px,transparent_4px_8px)]" />
              <span className="text-[10px] font-black tracking-[0.22em] uppercase text-white/35">Career stats</span>
              <span className="h-px flex-1 bg-[repeating-linear-gradient(90deg,rgba(255,255,255,0.18)_0_4px,transparent_4px_8px)]" />
            </div>
            <div className="grid grid-cols-2 md:grid-cols-4 gap-2 md:gap-3">
              <StatTile
                label={playerSessions.length === 1 ? "Night" : "Nights"}
                value={String(playerSessions.length)}
                caption="played"
                icon={Spade}
                hue="green"
                ready={loaded}
              />
              <StatTile
                label="Win rate"
                value={`${winRatePct}%`}
                caption={`${winsCount} of ${playerSessions.length} won`}
                icon={Target}
                hue="cyan"
                ready={loaded}
              />
              <StatTile
                label="Avg buy-in"
                value={formatMoney(avgBuyIn)}
                caption="per night"
                icon={PoundSterling}
                hue="yellow"
                ready={loaded}
              />
              <StatTile
                label="Food"
                value={formatMoney(totalFoodSpend)}
                caption="all nights"
                icon={Pizza}
                hue="pink"
                ready={loaded}
              />
            </div>
          </div>
        )}
        </div>
        </div>
        </Reveal>

        {/* First-run state: the signed-in owner of an empty profile gets a
            welcome instead of a wall of zeros and an empty chart. */}
        {showWelcome && <WelcomeCard playerName={playerName} rsvpHref="/account#next-game" />}

        {/* Running balance tile — only renders for non-admin players with an
            actual outstanding balance. Self-suppresses for the admin and
            for genuinely-clean accounts. */}
        <PlayerOutstandingBalance playerName={playerName} games={rawGames} settlements={settlements} />

        {loaded && playerSessions.length > 0 && (
          <Reveal i={1}>
            <NightBars nights={[...playerSessions].reverse()} />
          </Reveal>
        )}

        {/* Achievements grid — always renders so locked badges encourage
            new accounts to keep playing. */}
        {playerSessions.length > 0 && (
          <Reveal i={2}>
            <AchievementsGrid playerName={playerName} games={games} />
          </Reveal>
        )}

        <TrophyCabinet trophies={trophies} />

        {/* Personal Bests — derived from playerSessions. Self-suppresses
            for accounts with no history so a brand-new signup doesn't see
            a wall of "—". Laid out as engraved plaques; the biggest win is
            the gold one. */}
        {playerSessions.length > 0 && (
          <Reveal i={3}>
          <section className="bg-white/5 backdrop-blur-xl border border-white/10 rounded-2xl p-4 md:p-5 mb-4">
            <SectionHead
              icon={<Crown size={14} className="text-yellow-400" />}
              tone="yellow"
              title="Personal Bests"
            />
            <div className="grid grid-cols-2 md:grid-cols-3 gap-2 md:gap-3">
              <Plaque label="Biggest win" gold>
                <p className="text-lg md:text-xl font-black text-[#39FF14] tabular-nums drop-shadow-[0_0_10px_rgba(57,255,20,0.35)]">
                  {biggestWin > 0 ? formatNet(biggestWin) : "—"}
                </p>
                {biggestWinSession && biggestWin > 0 && (
                  <p className="text-xs text-yellow-200/60 truncate" title={biggestWinSession.date}>
                    {biggestWinSession.date}
                  </p>
                )}
              </Plaque>
              <Plaque label="Biggest loss">
                <p className="text-lg md:text-xl font-black text-red-400 tabular-nums">
                  {biggestLoss < 0 ? formatNet(biggestLoss) : "—"}
                </p>
                {biggestLossSession && biggestLoss < 0 && (
                  <p className="text-xs text-white/50 truncate" title={biggestLossSession.date}>
                    {biggestLossSession.date}
                  </p>
                )}
              </Plaque>
              <Plaque label="Longest win streak">
                <p className="text-lg md:text-xl font-black text-[#39FF14] tabular-nums">
                  {longestWinStreak}{" "}
                  <span className="text-xs font-bold text-white/40 uppercase tracking-widest">
                    session{longestWinStreak === 1 ? "" : "s"}
                  </span>
                </p>
              </Plaque>
              <Plaque label="Longest losing streak">
                <p className="text-lg md:text-xl font-black text-red-400 tabular-nums">
                  {longestLossStreak}{" "}
                  <span className="text-xs font-bold text-white/40 uppercase tracking-widest">
                    session{longestLossStreak === 1 ? "" : "s"}
                  </span>
                </p>
              </Plaque>
              <Plaque label="Debut">
                <p className="text-base md:text-lg font-black text-white tabular-nums leading-tight break-words">
                  {firstSession?.date ?? "—"}
                </p>
              </Plaque>
              <Plaque label="Most recent">
                <p className="text-base md:text-lg font-black text-white tabular-nums leading-tight break-words">
                  {mostRecentSession?.date ?? "—"}
                </p>
              </Plaque>
            </div>
          </section>
          </Reveal>
        )}

        {/* Recent Sessions — collapsible, links to history. Each night is a
            ticket stub: the date on a torn-off stub, the money on the body. */}
        <Reveal i={4}>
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
            <ul className="flex flex-col gap-2">
              {playerSessions.map((s) => {
                const positive = s.net >= 0;
                const [day, month, year] = s.date.split(" ");
                return (
                  <li key={s.id}>
                    <Link
                      href={`/games/history/${s.id}`}
                      className={`group relative flex items-stretch rounded-xl border border-white/10 bg-[linear-gradient(100deg,rgba(255,255,255,0.05),rgba(255,255,255,0.015))] transition-all focus:outline-none focus-visible:ring-2 focus-visible:ring-[#39FF14]/60 ${
                        positive
                          ? "hover:border-[#39FF14]/40 hover:shadow-[0_0_20px_rgba(57,255,20,0.2)]"
                          : "hover:border-red-400/40 hover:shadow-[0_0_20px_rgba(248,113,113,0.18)]"
                      }`}
                    >
                      {/* Stub: the date */}
                      <div className="flex w-14 md:w-16 shrink-0 flex-col items-center justify-center rounded-l-xl bg-black/25 py-2">
                        {day && month ? (
                          <>
                            <span className="text-[9px] font-black tracking-[0.18em] uppercase text-white/45">{month}</span>
                            <span className="text-xl leading-none font-black tabular-nums text-white my-0.5">{day}</span>
                            <span className="text-[9px] font-bold tracking-[0.14em] text-white/35 tabular-nums">{year}</span>
                          </>
                        ) : (
                          <span className="px-1 text-center text-[10px] font-bold leading-tight text-white/70">{s.date}</span>
                        )}
                      </div>
                      {/* Perforation with punched notches */}
                      <div aria-hidden="true" className="relative w-px shrink-0 bg-[repeating-linear-gradient(to_bottom,rgba(255,255,255,0.2)_0_3px,transparent_3px_7px)]">
                        <span className="absolute -top-[6px] -left-[5px] h-[10px] w-[11px] rounded-b-full bg-[#11151c] border-b border-white/10" />
                        <span className="absolute -bottom-[6px] -left-[5px] h-[10px] w-[11px] rounded-t-full bg-[#11151c] border-t border-white/10" />
                      </div>
                      {/* Body: the money */}
                      <div className="flex flex-1 min-w-0 items-center gap-2 px-3 py-2.5">
                        <div className="flex-1 min-w-0">
                          <p className="sr-only">{s.date}</p>
                          <div className="flex flex-wrap gap-x-3 gap-y-0.5 text-xs md:text-sm tabular-nums">
                            <span className="inline-flex items-center gap-1 whitespace-nowrap">
                              <span className="text-[10px] font-black tracking-widest uppercase text-white/35">In</span>
                              <span className="font-bold text-white/75">{formatMoney(s.buyIn)}</span>
                            </span>
                            <span className="inline-flex items-center gap-1 whitespace-nowrap">
                              <span className="text-[10px] font-black tracking-widest uppercase text-white/35">Out</span>
                              <span className="font-bold text-white/75">{formatMoney(s.cashOut)}</span>
                            </span>
                            <span className="inline-flex items-center gap-1 whitespace-nowrap">
                              <Pizza size={11} className="text-yellow-400/60" aria-hidden="true" /><span className="sr-only">Food</span>
                              <span className="font-bold text-white/75">{formatMoney(s.food)}</span>
                            </span>
                          </div>
                        </div>
                        <div className="shrink-0 flex items-center gap-1">
                          <span
                            className={`text-base md:text-lg font-black tabular-nums ${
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
                      </div>
                    </Link>
                  </li>
                );
              })}
            </ul>
          )}
        </CollapsibleSection>
        </Reveal>
        {/* Rivals — best opponent / nemesis, links to /rivals */}
        {playerSessions.length > 0 && (
          <Reveal i={5}>
            <ProfileRivals playerName={playerName} games={games} avatarMap={avatarMap} />
          </Reveal>
        )}

        {/* Head-to-Head — a fight card per opponent */}
        {h2hEntries.length > 0 && (
          <Reveal i={6}>
          <CollapsibleSection
            title="Head-to-Head"
            icon={<Swords className="text-cyan-400" size={18} />}
            collapseUnderHeight={900}
          >
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {h2hEntries.map(([opponent, record]) => {
                const total = record.wins + record.losses + record.draws;
                const winPct = total > 0 ? Math.round((record.wins / total) * 100) : 0;
                const isAhead = record.wins > record.losses;
                const isLevel = record.wins === record.losses;
                return (
                  <Link
                    key={opponent}
                    href={`/profile/${encodeURIComponent(opponent.toLowerCase().replace(/ /g, "-"))}`}
                    className="relative flex items-center gap-3 overflow-hidden bg-[linear-gradient(100deg,rgba(34,211,238,0.06),rgba(0,0,0,0.25)_55%)] hover:bg-white/5 border border-white/10 hover:border-cyan-400/40 hover:shadow-[0_0_20px_rgba(34,211,238,0.18)] rounded-xl p-3 pl-4 transition-all group"
                  >
                    <span
                      aria-hidden="true"
                      className={`absolute inset-y-0 left-0 w-1 ${
                        isLevel ? "bg-white/20" : isAhead ? "bg-[#39FF14] shadow-[0_0_10px_rgba(57,255,20,0.6)]" : "bg-red-400 shadow-[0_0_10px_rgba(248,113,113,0.5)]"
                      }`}
                    />
                    <div className="relative shrink-0">
                      <PlayerAvatar name={opponent} size={52} className="rounded-full border-2 border-white/10 group-hover:border-cyan-400/50 transition-colors" />
                      <span
                        aria-hidden="true"
                        className="absolute -bottom-1 -left-1 rounded-md bg-[#0E1117] border border-cyan-400/40 px-1 text-[9px] font-black italic tracking-widest text-cyan-400 leading-tight"
                      >
                        VS
                      </span>
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="text-base font-bold text-white/90 truncate">{opponent}</p>
                      <p className="text-sm text-white/40 tabular-nums">
                        <span className="text-[#39FF14] font-black">{record.wins}W</span>
                        <span className="mx-1 text-white/25">–</span>
                        <span className="text-red-400 font-black">{record.losses}L</span>
                        {record.draws > 0 && <span className="text-white/50 font-bold"> · {record.draws}D</span>}
                      </p>
                      <p className={`text-xs font-bold tabular-nums mt-1 ${record.netVs >= 0 ? "text-[#39FF14]/80" : "text-red-400/80"}`}>
                        you&apos;re {formatMoney(record.netVs, { signed: true })}
                      </p>
                    </div>
                    <div className="text-right shrink-0 rounded-lg border border-white/10 bg-black/30 px-2.5 py-1.5">
                      <p className={`text-lg font-black tabular-nums leading-none ${isAhead ? "text-[#39FF14]" : "text-red-400"}`}>{winPct}%</p>
                      <p className="mt-1 text-[10px] text-white/50 uppercase tracking-widest font-bold">win rate</p>
                    </div>
                  </Link>
                );
              })}
            </div>
          </CollapsibleSection>
          </Reveal>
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
            className="rounded-3xl p-[1.5px] w-full max-w-[min(92vw,22rem)] bg-[linear-gradient(135deg,#39FF14,rgba(34,211,238,0.35)_45%,rgba(255,255,255,0.08)_70%,rgba(250,204,21,0.45))] shadow-[0_0_40px_rgba(57,255,20,0.15)]"
          >
          <div className="bg-[linear-gradient(160deg,#141d19,#0E1117_60%)] rounded-[22.5px] p-4 sm:p-6 max-h-[92dvh] overflow-y-auto relative">
            <button
              onClick={closeCropper}
              disabled={isUploading}
              className="absolute top-2 right-2 inline-flex items-center justify-center w-11 h-11 text-white/50 hover:text-white disabled:opacity-40"
              aria-label="Cancel and close crop dialog"
            >
              <X size={20} />
            </button>
            <p className="inline-flex items-center gap-1.5 text-[10px] font-black tracking-[0.22em] uppercase text-white/40 mb-1">
              <Spade size={10} className="text-[#39FF14]/70" aria-hidden="true" /> Card portrait
            </p>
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
        </div>
      )}
    </main>
  );
}

/** Staggered entrance for each section of the card's stat sheet. Pure CSS
 *  (the site's `rise-in`), so the server-rendered numbers are visible before
 *  the page hydrates; reduced-motion users get no animation (globals.css). */
function Reveal({ i, className = "", children }: { i: number; className?: string; children: ReactNode }) {
  return (
    <div className={`rise-in ${className}`} style={{ "--rise-delay": `${i * 70}ms` } as CSSProperties}>
      {children}
    </div>
  );
}

/** An L-shaped foil bracket for a corner of the player card. */
function CardCorner({ className }: { className: string }) {
  return (
    <span
      aria-hidden="true"
      className={`pointer-events-none absolute h-3.5 w-3.5 rounded-tl-md border-t-2 border-l-2 border-[#39FF14]/45 ${className}`}
    />
  );
}

const SECTION_TONES = {
  yellow: "bg-yellow-400/10 border-yellow-400/30",
  green: "bg-[#39FF14]/10 border-[#39FF14]/30",
  cyan: "bg-cyan-400/10 border-cyan-400/30",
} as const;

function SectionHead({ icon, tone, title }: { icon: ReactNode; tone: keyof typeof SECTION_TONES; title: string }) {
  return (
    <div className="flex items-center gap-2 mb-3">
      <div className={`p-1.5 rounded-lg border shrink-0 ${SECTION_TONES[tone]}`}>{icon}</div>
      <h2 className="text-sm md:text-base font-black tracking-widest uppercase">{title}</h2>
      <span aria-hidden="true" className="ml-1 h-px flex-1 bg-gradient-to-r from-white/15 to-transparent" />
    </div>
  );
}

/** An engraved plaque for a personal best: rivets in the corners, the
 *  label stamped across the top. `gold` marks the headline record. */
function Plaque({ label, gold = false, children }: { label: string; gold?: boolean; children: ReactNode }) {
  return (
    <div
      className={`relative rounded-xl p-[1px] ${
        gold
          ? "bg-[linear-gradient(135deg,#FDE68A,#FACC15_35%,rgba(250,204,21,0.25)_70%,#FDE68A)] shadow-[0_0_18px_rgba(250,204,21,0.2)]"
          : "bg-[linear-gradient(135deg,rgba(255,255,255,0.18),rgba(255,255,255,0.04)_50%,rgba(255,255,255,0.12))]"
      }`}
    >
      <div
        className={`relative h-full rounded-[11px] px-3 pt-2.5 pb-3 shadow-[inset_0_1px_0_rgba(255,255,255,0.06),inset_0_-8px_16px_rgba(0,0,0,0.25)] ${
          gold ? "bg-[linear-gradient(160deg,#2a2410,#13120c_70%)]" : "bg-[linear-gradient(160deg,#1a1f27,#0f1218_70%)]"
        }`}
      >
        {["top-1.5 left-1.5", "top-1.5 right-1.5", "bottom-1.5 left-1.5", "bottom-1.5 right-1.5"].map((pos) => (
          <span
            key={pos}
            aria-hidden="true"
            className={`absolute ${pos} h-1 w-1 rounded-full ${gold ? "bg-yellow-200/60" : "bg-white/20"}`}
          />
        ))}
        <p
          className={`flex items-center gap-1 text-xs font-bold tracking-widest uppercase pb-1 mb-1.5 border-b ${
            gold ? "text-yellow-300 border-yellow-400/25" : "text-white/40 border-white/10"
          }`}
        >
          {gold && <Trophy size={11} aria-hidden="true" className="shrink-0" />}
          {label}
        </p>
        {children}
      </div>
    </div>
  );
}
