"use client";

import { Skeleton } from "@/components/Skeleton";

import { useState, useEffect, useMemo } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { UserCircle, Save, LogOut, Lock, ChevronRight, BadgeCheck, Wallet, UserX, Settings, BookOpen, KeyRound, IdCard, AlertTriangle, CheckCircle2 } from "lucide-react";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";
import { validatePassword } from "@/lib/validation";
import { fallbackPlayerName, RENAME_HINT } from "@/lib/player-name-claims";
import { emitProfileUpdated } from "@/lib/profile-events";
import { profileSlug } from "@/lib/registered-players";
import { type HistoricalGame } from "@/lib/historical-games";
import { getEffectiveHistoricalGames, fetchEffectiveGames, hasGameStoreCache } from "@/lib/game-store";
import PlayerAvatar from "@/components/PlayerAvatar";
import NotificationSettings from "@/components/NotificationSettings";
import { unregisterThisBrowser } from "@/lib/web-push-client";
import { normaliseHandle, PROVIDER_LABEL, type PaymentHandles } from "@/lib/payment-links";
import { clearRegisteredPlayersCache } from "@/lib/registered-players";
import { refreshSharedDataSafely } from "@/lib/refresh-shared-data";
import BackLink from "@/components/BackLink";
import AccountBalance from "@/components/AccountBalance";
import { useMyBalance } from "@/lib/use-my-balance";
import CollapsibleSection from "@/components/CollapsibleSection";
import DeleteAccountSection from "@/components/DeleteAccountSection";
import DownloadMyDataSection from "@/components/DownloadMyDataSection";
import WelcomeCard from "@/components/WelcomeCard";
import { NextGameCard, FormCard } from "@/components/MeDashboard";
import { accountPlayerKeys } from "@/lib/account-roster-keys";
import { escapeIlike } from "@/lib/sql-escape";

type AccountUser = {
  id: string;
  email: string;
  created_at?: string;
};

export default function AccountPage() {
  const [user, setUser] = useState<AccountUser | null>(null);
  const [playerName, setPlayerName] = useState("");
  const [originalName, setOriginalName] = useState("");
  const [avatarUrl, setAvatarUrl] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const [games, setGames] = useState<HistoricalGame[]>(() =>
    hasGameStoreCache() ? getEffectiveHistoricalGames() : [],
  );
  // Tracks the games fetch independently of the auth `loading` flag above —
  // the page skeleton clears when auth resolves, which can be before the
  // games arrive, so the session-count line needs its own gate.
  const [gamesLoaded, setGamesLoaded] = useState<boolean>(() => hasGameStoreCache());

  useEffect(() => {
    let cancelled = false;
    const sb = createSupabaseBrowserClient();
    fetchEffectiveGames(sb)
      .then((res) => {
        if (!cancelled) setGames(res);
      })
      .finally(() => {
        if (!cancelled) setGamesLoaded(true);
      });
    return () => { cancelled = true; };
  }, []);

  // Password change state
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [pwSaving, setPwSaving] = useState(false);
  const [pwError, setPwError] = useState("");
  const [pwSuccess, setPwSuccess] = useState("");

  // Payment handles — used by the history page to render tap-to-pay
  // deep-links next to each settlement row. Stored without a URL prefix or
  // @ sign; normaliseHandle() strips both on input.
  const [monzoHandle, setMonzoHandle] = useState("");
  const [paypalHandle, setPaypalHandle] = useState("");
  const [pmSaving, setPmSaving] = useState(false);
  const [pmError, setPmError] = useState("");
  const [pmSuccess, setPmSuccess] = useState("");

  // Roster names this account answers to (player name + admin-set aliases).
  const [keys, setKeys] = useState<string[] | null>(null);
  // Whether a `players` roster row exists for the name. The host adds players;
  // a signed-in name with no roster row and no games isn't linked to anyone.
  const [rosterRow, setRosterRow] = useState<boolean | null>(null);

  // Owing drives the Balance-card reorder below (E4) — called once here so
  // the page knows the ordering before AccountBalance mounts and runs the
  // same hook itself for its own rendering.
  const { owes: owesMoney } = useMyBalance(user?.id ?? null);

  const lowerName = (originalName || playerName).toLowerCase();
  const sessionCount = useMemo(() => {
    if (!lowerName) return 0;
    const names = keys && keys.length > 0 ? keys : [lowerName];
    return games.filter((g) =>
      g.players.some((p) => names.includes(p.name.toLowerCase())),
    ).length;
  }, [lowerName, games, keys]);
  const profileHref = lowerName ? `/profile/${profileSlug(originalName || playerName)}` : null;

  const router = useRouter();
  const supabase = createSupabaseBrowserClient();

  useEffect(() => {
    const load = async () => {
      try {
        const { data } = await supabase.auth.getUser();
        if (!data.user || !data.user.email) {
          router.push("/login");
          return;
        }

        setUser({
          id: data.user.id,
          email: data.user.email,
          created_at: data.user.created_at,
        });

        const { data: userProfile, error } = await supabase
          .from("users")
          .select("player_name, monzo_handle, paypal_handle")
          .eq("email", data.user.email)
          .single();

        if (error && error.code === "PGRST116") {
          // No profile row — usually means the auth.users → users trigger
          // hasn't been installed, or this account predates it. Self-heal by
          // creating one with a neutral name (the email's first part often
          // breaks the player-name rule, e.g. "john.smith"). Toby can rename it.
          const fallbackName = fallbackPlayerName(data.user.id);
          await supabase.from("users").insert({
            user_id: data.user.id,
            email: data.user.email,
            player_name: fallbackName,
            is_admin: false,
          });
          clearRegisteredPlayersCache();
          void refreshSharedDataSafely();
          setPlayerName(fallbackName);
          setOriginalName(fallbackName);
        } else if (!error && userProfile?.player_name) {
          setPlayerName(userProfile.player_name);
          setOriginalName(userProfile.player_name);
          // Pre-fill payment handles if they're set. We tolerate the columns
          // being missing — that's the state before the Phase A migration is
          // applied, in which case `select(...)` returns undefined keys.
          setMonzoHandle((userProfile as { monzo_handle?: string | null }).monzo_handle ?? "");
          setPaypalHandle((userProfile as { paypal_handle?: string | null }).paypal_handle ?? "");
        }

        // Pull the avatar from the players table (separate from users — this
        // is shared with the historical-game roster).
        const nameForAvatar = (userProfile?.player_name as string | undefined) ?? null;
        if (nameForAvatar) {
          const [{ data: playerRow }, acct] = await Promise.all([
            supabase
              .from("players")
              .select("avatar_url")
              .ilike("name", escapeIlike(nameForAvatar))
              .maybeSingle(),
            accountPlayerKeys(supabase, data.user.id),
          ]);
          setAvatarUrl(playerRow?.avatar_url ?? null);
          setRosterRow(Boolean(playerRow));
          setKeys(acct.keys);
        } else {
          setRosterRow(false);
          setKeys([]);
        }
      } finally {
        setLoading(false);
      }
    };

    load();
  }, [supabase, router]);

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;

    setPwError("");
    setPwSuccess("");

    if (!currentPassword) {
      setPwError("Enter your current password to confirm.");
      return;
    }
    const passwordError = validatePassword(newPassword);
    if (passwordError) {
      setPwError(passwordError);
      return;
    }
    if (newPassword !== confirmPassword) {
      setPwError("New passwords don't match.");
      return;
    }
    if (newPassword === currentPassword) {
      setPwError("New password must be different from your current one.");
      return;
    }

    setPwSaving(true);
    try {
      // Re-verify by signing in with the current password — Supabase doesn't
      // require this for updateUser, but it's the only sane UX guard against
      // someone with a hijacked session changing the password.
      const { error: verifyError } = await supabase.auth.signInWithPassword({
        email: user.email,
        password: currentPassword,
      });

      if (verifyError) {
        setPwError("Current password is incorrect.");
        setPwSaving(false);
        return;
      }

      const { error: updateError } = await supabase.auth.updateUser({
        password: newPassword,
      });

      if (updateError) {
        setPwError(updateError.message || "Failed to update password.");
        setPwSaving(false);
        return;
      }

      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
      setPwSuccess("Password updated.");
      setTimeout(() => setPwSuccess(""), 3000);
    } catch (err) {
      setPwError(err instanceof Error ? err.message : "Something went wrong.");
    } finally {
      setPwSaving(false);
    }
  };

  // Validate each non-empty handle, then UPDATE the columns. We deliberately
  // write back the *normalised* value (no @ prefix, no URL) so the row
  // converges on a clean canonical form even when the user pastes a full
  // monzo.me link.
  const handleSavePaymentHandles = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    setPmError("");
    setPmSuccess("");

    const toCheck: { value: string; label: string }[] = [
      { value: monzoHandle, label: PROVIDER_LABEL.monzo },
      { value: paypalHandle, label: PROVIDER_LABEL.paypal },
    ];
    for (const f of toCheck) {
      if (!f.value.trim()) continue;
      if (normaliseHandle(f.value) === null) {
        setPmError(`${f.label} handle looks invalid — letters, numbers, dots, dashes, and underscores only.`);
        return;
      }
    }

    setPmSaving(true);
    try {
      const update: Partial<PaymentHandles> & { updated_at: string } = {
        monzo: monzoHandle.trim() ? normaliseHandle(monzoHandle) : null,
        paypal: paypalHandle.trim() ? normaliseHandle(paypalHandle) : null,
        updated_at: new Date().toISOString(),
      };
      // The DB columns are snake_case; the in-memory shape is camelCase.
      const { error } = await supabase
        .from("users")
        .update({
          monzo_handle: update.monzo,
          paypal_handle: update.paypal,
          updated_at: update.updated_at,
        })
        .eq("email", user.email);
      if (error) {
        // The most likely failure is the migration not being applied yet.
        // That's a Toby-only, pre-launch state, so don't name it to a
        // player — log the real reason for whoever's debugging, and show
        // everyone else the same friendly message either way.
        const msg = error.message || "Couldn't save payment handles.";
        const looksLikeMissingColumn = /column .* does not exist/i.test(msg);
        if (looksLikeMissingColumn) console.error("[account] payment handle columns missing:", msg);
        setPmError(
          looksLikeMissingColumn
            ? "Couldn't save your payment details right now — please try again, or tell Toby if it keeps happening."
            : msg,
        );
        return;
      }
      setMonzoHandle(update.monzo ?? "");
      setPaypalHandle(update.paypal ?? "");
      setPmSuccess("Payment handles saved.");
      setTimeout(() => setPmSuccess(""), 3000);
    } catch (err) {
      setPmError(err instanceof Error ? err.message : "Something went wrong.");
    } finally {
      setPmSaving(false);
    }
  };

  const handleLogout = async () => {
    await unregisterThisBrowser();
    await supabase.auth.signOut();
    emitProfileUpdated();
    router.push("/");
    router.refresh();
  };

  if (loading) {
    return <AccountSkeleton />;
  }

  if (!user) return null;

  // Signed in, but the name doesn't match anyone on the roster and there's
  // no history under it (or its aliases) — nothing to build a dashboard from.
  const unlinked = gamesLoaded && rosterRow === false && sessionCount === 0;
  // Linked player who hasn't played yet.
  const firstRun = gamesLoaded && rosterRow !== null && !unlinked && sessionCount === 0;

  const displayName = originalName || playerName;
  const memberSince = user.created_at
    ? new Date(user.created_at).toLocaleDateString("en-GB", {
        year: "numeric", month: "long", day: "numeric",
      })
    : "N/A";

  return (
    <main className="flex-1 flex flex-col md:min-h-0 md:overflow-auto bg-[radial-gradient(circle_at_top,_rgba(57,255,20,0.06)_0%,_rgba(14,17,23,1)_60%)] text-[#FAFAFA] px-4 md:px-6 xl:px-12 py-5">
      <BackLink fallbackHref="/" fallbackLabel="Dashboard" className="mb-6" />

      <div className="max-w-3xl">
        {/* Header: a glowing badge + gradient title, same family as Polls/Games. */}
        <header className="flex items-center gap-4 mb-7 animate-fade-up">
          <div className="relative shrink-0 w-12 h-12 md:w-14 md:h-14 rounded-2xl bg-gradient-to-br from-[#39FF14]/20 via-[#39FF14]/5 to-cyan-400/15 border border-[#39FF14]/30 shadow-[0_0_24px_rgba(57,255,20,0.18)] flex items-center justify-center">
            <UserCircle className="text-[#39FF14] drop-shadow-[0_0_6px_rgba(57,255,20,0.6)]" size={24} aria-hidden="true" />
            <span aria-hidden="true" className="absolute -bottom-1 -right-1 w-5 h-5 rounded-full bg-[#0E1117] border border-[#39FF14]/40 text-[10px] leading-none text-[#39FF14] flex items-center justify-center">
              ♠
            </span>
          </div>
          <div className="min-w-0">
            <h1 className="text-3xl md:text-4xl font-black tracking-tight uppercase leading-none bg-gradient-to-r from-white via-white to-[#39FF14] bg-clip-text text-transparent">
              Me
            </h1>
            <p className="text-white/50 text-sm md:text-base mt-1.5">Your next game, money and form</p>
          </div>
        </header>

        {/* Your Profile — links the auth account to the historical player
            profile by name match. Encourages users to claim their stats. */}
        {unlinked && (
          <section
            aria-labelledby="unlinked-heading"
            className="relative overflow-hidden bg-gradient-to-br from-amber-500/[0.12] via-white/[0.04] to-transparent backdrop-blur-xl border border-amber-400/30 rounded-2xl p-5 md:p-6 mb-6 shadow-[0_0_24px_rgba(234,179,8,0.08)] animate-fade-up"
          >
            <FoilEdge tone="amber" />
            <div className="flex items-start gap-4">
              {/* Empty card slot: dashed outline where the member card would be. */}
              <div aria-hidden="true" className="shrink-0 w-14 h-14 rounded-full border-2 border-dashed border-amber-400/50 bg-amber-400/5 flex items-center justify-center">
                <UserX size={22} className="text-amber-300" />
              </div>
              <div className="min-w-0">
                <span className="inline-flex items-center gap-1 mb-1.5 px-2 py-0.5 rounded-full text-[10px] font-black tracking-widest uppercase text-amber-300 bg-amber-400/10 border border-amber-400/30">
                  Unclaimed
                </span>
                <h2 id="unlinked-heading" className="text-lg md:text-xl font-black uppercase tracking-tight leading-tight">Not linked to a player yet</h2>
                <p className="text-sm text-white/60 mt-1.5 max-w-xl">
                  You&apos;re signed in, but there&apos;s no player called{" "}
                  <span className="font-bold text-white">{displayName || "your name"}</span>{" "}
                  on the roster, so there are no games to show. Ask Toby to add you as a player,
                  or to rename your account if you already play under a different name.
                </p>
              </div>
            </div>
          </section>
        )}

        {/* Member card: the signed-in player's "club card" — avatar in a foil
            ring, verified chip, session count stamped on, and a stub that
            leads to the full profile. */}
        {!unlinked && profileHref && (
          <Link
            href={profileHref}
            className="group relative block overflow-hidden mb-6 rounded-2xl border border-[#39FF14]/30 hover:border-[#39FF14]/60 bg-[linear-gradient(135deg,rgba(57,255,20,0.10)_0%,rgba(255,255,255,0.04)_45%,rgba(34,211,238,0.08)_100%)] backdrop-blur-xl shadow-[0_0_30px_rgba(57,255,20,0.08)] hover:shadow-[0_0_20px_rgba(57,255,20,0.4)] transition-[border-color,box-shadow] animate-fade-up"
          >
            <FoilEdge />
            {/* Faint suit watermark — decoration only. */}
            <span aria-hidden="true" className="pointer-events-none absolute -right-3 -top-6 text-[120px] leading-none text-white/[0.035] font-black select-none">
              ♠
            </span>
            <div className="flex items-stretch">
              <div className="flex-1 min-w-0 flex items-center gap-4 p-4 md:p-5">
                <div className="relative shrink-0 rounded-full p-[2px] bg-[conic-gradient(from_200deg,#39FF14,#22d3ee,#39FF14_60%,rgba(57,255,20,0.2),#39FF14)] shadow-[0_0_18px_rgba(57,255,20,0.35)]">
                  <PlayerAvatar
                    name={displayName}
                    avatarUrl={avatarUrl}
                    size={60}
                    className="rounded-full border-2 border-[#0E1117] shrink-0"
                  />
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 mb-1">
                    <span className="inline-flex items-center gap-1 text-[10px] font-black tracking-widest uppercase text-black bg-[#39FF14] rounded-full px-2 py-0.5 shadow-[0_0_10px_rgba(57,255,20,0.5)]">
                      <BadgeCheck size={11} aria-hidden="true" />
                      Verified
                    </span>
                    <span aria-hidden="true" className="text-xs tracking-[0.3em] text-white/25">♠♥♦♣</span>
                  </div>
                  <p className="text-xl md:text-2xl font-black tracking-tight leading-tight group-hover:text-[#39FF14] transition-colors truncate">
                    {displayName}
                  </p>
                  {gamesLoaded ? (
                    <p className="text-sm text-white/55 mt-0.5">
                      {sessionCount > 0
                        ? `${sessionCount} session${sessionCount === 1 ? "" : "s"} on record`
                        : "No history yet — your stats will appear after your first session"}
                    </p>
                  ) : (
                    <span className="mt-1.5 block h-4 w-44 rounded bg-white/10 animate-pulse [contain:paint]" />
                  )}
                </div>
              </div>
              {/* Stub: perforated edge + session count, like a ticket tear-off. */}
              <div className="relative shrink-0 w-20 sm:w-24 flex flex-col items-center justify-center gap-1 border-l border-dashed border-white/15 bg-black/20 px-2">
                <span aria-hidden="true" className="absolute -top-2 -left-2 w-4 h-4 rounded-full bg-[#0E1117] border border-[#39FF14]/30" />
                <span aria-hidden="true" className="absolute -bottom-2 -left-2 w-4 h-4 rounded-full bg-[#0E1117] border border-[#39FF14]/30" />
                {gamesLoaded && sessionCount > 0 ? (
                  <>
                    <span className="text-2xl md:text-3xl font-black leading-none text-[#39FF14] drop-shadow-[0_0_8px_rgba(57,255,20,0.5)] tabular-nums">
                      {sessionCount}
                    </span>
                    <span className="text-[9px] font-black tracking-widest uppercase text-white/45">
                      {sessionCount === 1 ? "Session" : "Sessions"}
                    </span>
                  </>
                ) : gamesLoaded ? (
                  <span className="text-sm font-black tracking-widest uppercase text-[#39FF14] drop-shadow-[0_0_8px_rgba(57,255,20,0.5)]">New</span>
                ) : (
                  <span className="text-[10px] font-black tracking-widest uppercase text-white/45 text-center">Profile</span>
                )}
                <span className="inline-flex items-center text-[9px] font-black tracking-widest uppercase text-white/35 group-hover:text-[#39FF14] transition-colors mt-1">
                  View
                  <ChevronRight size={12} aria-hidden="true" />
                </span>
              </div>
            </div>
          </Link>
        )}

        {/* Dashboard: next game + RSVP, running balance, recent form. A
            player with no games yet gets the welcome card instead of the
            (empty) money and form cards. */}
        {!unlinked && (
          <div className="flex flex-col gap-4 mb-8">
            {firstRun && (
              <WelcomeCard playerName={displayName} rsvpHref="#next-game" />
            )}
            {/* When the player owes money, the Balance card jumps above
                Next Game (E4) — a brand-new player can't owe anything, so
                this never fires alongside firstRun. */}
            <div className={!firstRun && owesMoney ? "order-2" : undefined}>
              <NextGameCard userId={user.id} />
            </div>
            {!firstRun && (
              <div
                className={`grid grid-cols-1 md:grid-cols-2 gap-4 items-start ${
                  owesMoney ? "order-1" : ""
                }`}
              >
                {/* Running balance across every unsettled game. */}
                <AccountBalance userId={user.id} games={games} gamesLoaded={gamesLoaded} />
                <FormCard games={games} gamesLoaded={gamesLoaded} keys={keys} />
              </div>
            )}
          </div>
        )}

        {/* Settings divider: label + fading foil rule. */}
        <div className="flex items-center gap-3 mb-4">
          <div className="flex items-center gap-2 shrink-0">
            <Settings size={15} className="text-[#39FF14]/70" aria-hidden="true" />
            <h2 className="text-xs font-black tracking-[0.25em] uppercase text-white/55">Settings</h2>
          </div>
          <span aria-hidden="true" className="flex-1 h-px bg-gradient-to-r from-[#39FF14]/40 via-white/10 to-transparent" />
        </div>

        <CollapsibleSection
          title="Profile & Password"
          icon={<IconTile><UserCircle className="text-[#39FF14]" size={16} /></IconTile>}
          subtitle={<span className="text-xs text-white/45">Your name, email and sign-in</span>}
          defaultOpen={unlinked}
          className="mb-4"
        >
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 md:gap-5">
          {/* Profile. Player names are locked (review A2): history, alerts
              and payments follow the name, so only Toby renames. */}
          <div className="relative overflow-hidden bg-black/30 border border-white/10 rounded-2xl p-4 md:p-5 flex flex-col">
            <FoilEdge />
            <PanelHeading icon={<IdCard size={15} className="text-[#39FF14]" aria-hidden="true" />} tone="green">
              Profile
            </PanelHeading>

            <div className="space-y-4 flex-1">
              <div>
                <label htmlFor="account-player-name" className={LABEL}>
                  Player Name
                </label>
                <div className="relative">
                  <input
                    id="account-player-name"
                    type="text"
                    value={playerName}
                    readOnly
                    aria-readonly="true"
                    aria-describedby="player-name-hint"
                    className={`${LOCKED_INPUT} font-bold`}
                  />
                  <LockedTag />
                </div>
                <p id="player-name-hint" className={HINT}>{RENAME_HINT}</p>
              </div>

              <div>
                <label htmlFor="account-email" className={LABEL}>
                  Email
                </label>
                <div className="relative">
                  <input
                    id="account-email"
                    type="email"
                    value={user.email}
                    disabled
                    aria-describedby="account-email-hint"
                    className={LOCKED_INPUT}
                  />
                  <LockedTag />
                </div>
                <p id="account-email-hint" className={HINT}>Email cannot be changed</p>
              </div>
            </div>
          </div>

          {/* Password */}
          <form
            onSubmit={handleChangePassword}
            className="relative overflow-hidden bg-black/30 border border-white/10 rounded-2xl p-4 md:p-5 flex flex-col"
            noValidate
          >
            <FoilEdge tone="cyan" />
            <PanelHeading icon={<KeyRound size={15} className="text-cyan-300" aria-hidden="true" />} tone="cyan">
              Change Password
            </PanelHeading>

            <div className="space-y-4 flex-1">
              <div>
                <label htmlFor="account-current-password" className={LABEL}>
                  Current Password
                </label>
                <input
                  id="account-current-password"
                  type="password"
                  value={currentPassword}
                  onChange={(e) => { setCurrentPassword(e.target.value); setPwError(""); }}
                  autoComplete="current-password"
                  className={CYAN_INPUT}
                />
              </div>
              <div aria-hidden="true" className="h-px bg-[repeating-linear-gradient(to_right,rgba(255,255,255,0.14)_0_4px,transparent_4px_8px)]" />
              <div>
                <label htmlFor="account-new-password" className={LABEL}>
                  New Password
                </label>
                <input
                  id="account-new-password"
                  type="password"
                  value={newPassword}
                  onChange={(e) => { setNewPassword(e.target.value); setPwError(""); }}
                  autoComplete="new-password"
                  className={CYAN_INPUT}
                />
              </div>
              <div>
                <label htmlFor="account-confirm-password" className={LABEL}>
                  Confirm New Password
                </label>
                <input
                  id="account-confirm-password"
                  type="password"
                  value={confirmPassword}
                  onChange={(e) => { setConfirmPassword(e.target.value); setPwError(""); }}
                  autoComplete="new-password"
                  className={CYAN_INPUT}
                />
              </div>

              {pwError && (
                <div role="alert" aria-live="polite" className={ERROR_BOX}>
                  <AlertTriangle size={16} className="text-red-400 shrink-0 mt-0.5" aria-hidden="true" />
                  <p className="text-sm font-semibold text-red-400">{pwError}</p>
                </div>
              )}

              {pwSuccess && (
                <div className={SUCCESS_BOX}>
                  <CheckCircle2 size={16} className="text-[#39FF14] shrink-0 mt-0.5" aria-hidden="true" />
                  <p className="text-sm font-semibold text-[#39FF14]">{pwSuccess}</p>
                </div>
              )}
            </div>

            <button
              type="submit"
              disabled={pwSaving}
              className="w-full min-h-11 bg-gradient-to-r from-cyan-400/25 to-cyan-400/10 hover:from-cyan-400/35 hover:to-cyan-400/20 border border-cyan-400/50 text-cyan-300 font-black uppercase tracking-widest text-sm py-3 rounded-xl shadow-[0_0_14px_rgba(34,211,238,0.12)] hover:shadow-[0_0_22px_rgba(34,211,238,0.35)] transition-[background-color,box-shadow] disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2 mt-6"
            >
              <Lock size={16} aria-hidden="true" />
              {pwSaving ? "Updating..." : "Update Password"}
            </button>
          </form>
        </div>
        </CollapsibleSection>

        {/* Payment handles — drives the one-tap pay buttons on each
            settlement row. All three providers are optional; the buttons
            only render for the ones we've got. */}
        <CollapsibleSection
          title="Payment handles"
          icon={<IconTile><Wallet className="text-[#39FF14]" size={16} /></IconTile>}
          subtitle={<span className="text-xs text-white/45">Tap-to-pay links on settle-ups</span>}
          className="mb-4"
        >
        <form
          onSubmit={handleSavePaymentHandles}
          className="flex flex-col"
          noValidate
        >
          <p className="text-xs text-white/50 mb-4">
            Settlement rows show a tap-to-pay button for each handle you fill in.
            Paste your username or the full link — we&apos;ll clean it up.
          </p>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {/* Each handle sits on a little "payment card" with the
                provider's own colour as its chip. */}
            <div className="relative overflow-hidden rounded-2xl border border-white/10 bg-[linear-gradient(135deg,rgba(255,79,64,0.10)_0%,rgba(0,0,0,0.3)_55%)] p-3.5">
              <span aria-hidden="true" className="pointer-events-none absolute top-0 inset-x-5 h-px bg-gradient-to-r from-transparent via-[#FF4F40]/60 to-transparent" />
              <div className="flex items-center gap-2 mb-2.5">
                <span aria-hidden="true" className="w-6 h-4 rounded-[4px] bg-gradient-to-br from-[#FF4F40] to-[#14233C] border border-white/20" />
                <label htmlFor="account-monzo-handle" className="text-xs font-black text-white/70 uppercase tracking-widest">
                  Monzo
                </label>
              </div>
              <div className={HANDLE_FIELD}>
                <span className="text-white/40 text-sm shrink-0 font-mono">monzo.me/</span>
                <input
                  id="account-monzo-handle"
                  type="text"
                  value={monzoHandle}
                  onChange={(e) => { setMonzoHandle(e.target.value); setPmError(""); }}
                  placeholder="handle"
                  maxLength={64}
                  autoComplete="off"
                  className="flex-1 min-w-0 bg-transparent text-white font-semibold placeholder-white/30 focus:outline-none"
                />
              </div>
            </div>

            <div className="relative overflow-hidden rounded-2xl border border-white/10 bg-[linear-gradient(135deg,rgba(0,112,224,0.14)_0%,rgba(0,0,0,0.3)_55%)] p-3.5">
              <span aria-hidden="true" className="pointer-events-none absolute top-0 inset-x-5 h-px bg-gradient-to-r from-transparent via-[#3B9BFF]/60 to-transparent" />
              <div className="flex items-center gap-2 mb-2.5">
                <span aria-hidden="true" className="w-6 h-4 rounded-[4px] bg-gradient-to-br from-[#0070E0] to-[#003087] border border-white/20" />
                <label htmlFor="account-paypal-handle" className="text-xs font-black text-white/70 uppercase tracking-widest">
                  PayPal
                </label>
              </div>
              <div className={HANDLE_FIELD}>
                <span className="text-white/40 text-sm shrink-0 font-mono">paypal.me/</span>
                <input
                  id="account-paypal-handle"
                  type="text"
                  value={paypalHandle}
                  onChange={(e) => { setPaypalHandle(e.target.value); setPmError(""); }}
                  placeholder="handle"
                  maxLength={64}
                  autoComplete="off"
                  className="flex-1 min-w-0 bg-transparent text-white font-semibold placeholder-white/30 focus:outline-none"
                />
              </div>
            </div>
          </div>

          {pmError && (
            <div role="alert" aria-live="polite" className={`${ERROR_BOX} mt-4`}>
              <AlertTriangle size={16} className="text-red-400 shrink-0 mt-0.5" aria-hidden="true" />
              <p className="text-sm font-semibold text-red-400">{pmError}</p>
            </div>
          )}
          {pmSuccess && (
            <div className={`${SUCCESS_BOX} mt-4`}>
              <CheckCircle2 size={16} className="text-[#39FF14] shrink-0 mt-0.5" aria-hidden="true" />
              <p className="text-sm font-semibold text-[#39FF14]">{pmSuccess}</p>
            </div>
          )}

          <button
            type="submit"
            disabled={pmSaving}
            className="w-full sm:w-auto sm:self-start min-h-11 bg-[#39FF14] hover:bg-[#5BFF3D] text-black font-black uppercase tracking-widest text-sm py-3 px-6 rounded-xl shadow-[0_0_14px_rgba(57,255,20,0.3)] hover:shadow-[0_0_24px_rgba(57,255,20,0.6)] transition-[background-color,box-shadow] disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2 mt-5"
          >
            <Save size={16} aria-hidden="true" />
            {pmSaving ? "Saving..." : "Save Payment Handles"}
          </button>
        </form>
        </CollapsibleSection>

        {/* Push notifications for this browser / home-screen install */}
        <div className="mb-4">
          <NotificationSettings />
        </div>

        {/* Self-service CSV of the player's own games and payments. The
            /api/account/export route works out whose data it is from the
            signed-in session on the server, not from anything sent here. */}
        <div className="mb-4">
          <DownloadMyDataSection />
        </div>

        {/* Revisitable guide to the app's features (UX2-3) */}
        <Link
          href="/how-it-works"
          className="group relative overflow-hidden mb-4 flex items-center gap-4 bg-gradient-to-r from-cyan-400/[0.07] via-white/5 to-white/5 backdrop-blur-xl border border-white/10 hover:border-[#39FF14]/40 hover:shadow-[0_0_20px_rgba(57,255,20,0.25)] rounded-2xl p-4 md:p-5 transition-[border-color,box-shadow]"
        >
          <FoilEdge tone="cyan" />
          <div className="relative shrink-0 w-11 h-11 rounded-xl bg-gradient-to-br from-cyan-400/20 to-[#39FF14]/10 border border-cyan-400/30 flex items-center justify-center">
            <BookOpen className="text-cyan-300" size={20} aria-hidden="true" />
          </div>
          <div className="min-w-0 flex-1">
            <h2 className="text-base md:text-lg font-black uppercase tracking-tight group-hover:text-[#39FF14] transition-colors">How it works</h2>
            <p className="text-sm text-white/60">
              A plain-English guide to voting, the live table, settling up and the stats.
            </p>
          </div>
          <ChevronRight size={18} className="text-white/40 group-hover:text-[#39FF14] group-hover:translate-x-0.5 transition-[color,transform] shrink-0" aria-hidden="true" />
        </Link>

        {/* Session info + logout: a ticket with the member-since date and a
            tear-off stub holding the logout button. */}
        <div className="relative mt-6 rounded-2xl bg-white/5 backdrop-blur-xl border border-white/10">
          <FoilEdge />
          <div className="flex flex-col sm:flex-row sm:items-stretch">
            <div className="flex-1 p-5">
              <h2 className="text-base md:text-lg font-black uppercase tracking-tight mb-4">Session</h2>
              <div className="grid grid-cols-2 gap-3">
                <div className="rounded-xl bg-[#39FF14]/[0.06] border border-[#39FF14]/20 px-3 py-2.5">
                  <p className="text-[10px] font-black text-white/45 uppercase tracking-widest mb-1">Status</p>
                  <p className="inline-flex items-center gap-1.5 text-sm text-[#39FF14] font-bold">
                    <span aria-hidden="true" className="w-1.5 h-1.5 rounded-full bg-[#39FF14] shadow-[0_0_6px_rgba(57,255,20,0.9)]" />
                    Active
                  </p>
                </div>
                <div className="rounded-xl bg-black/30 border border-white/5 px-3 py-2.5">
                  <p className="text-[10px] font-black text-white/45 uppercase tracking-widest mb-1">Member Since</p>
                  <p className="text-sm text-white/80 font-semibold">{memberSince}</p>
                </div>
              </div>
            </div>
            {/* Stub. Perforation runs across on phones, down on wider screens. */}
            <div className="relative flex items-center justify-center p-5 pt-4 sm:pt-5 border-t sm:border-t-0 sm:border-l border-dashed border-white/15 sm:w-44">
              <span aria-hidden="true" className="absolute -top-2 -left-2 sm:-left-2 w-4 h-4 rounded-full bg-[#0E1117] border border-white/10" />
              <span aria-hidden="true" className="absolute -top-2 -right-2 sm:right-auto sm:top-auto sm:-bottom-2 sm:-left-2 w-4 h-4 rounded-full bg-[#0E1117] border border-white/10" />
              <button
                onClick={handleLogout}
                className="w-full min-h-11 bg-red-500/15 hover:bg-red-500/25 border border-red-500/50 text-red-400 font-black uppercase tracking-widest text-sm py-3 rounded-xl hover:shadow-[0_0_18px_rgba(239,68,68,0.3)] transition-[background-color,box-shadow] flex items-center justify-center gap-2"
              >
                <LogOut size={16} aria-hidden="true" />
                Logout
              </button>
            </div>
          </div>
        </div>

        <DeleteAccountSection />
      </div>
    </main>
  );
}

// --- Shared field styles ---------------------------------------------------
const LABEL = "block text-[11px] font-black text-white/55 uppercase mb-2 tracking-widest";
const HINT = "text-xs text-white/55 mt-2";
const LOCKED_INPUT =
  "w-full bg-black/50 border border-dashed border-white/15 rounded-xl pl-4 pr-24 py-3 text-white/55 cursor-not-allowed truncate";
const CYAN_INPUT =
  "w-full bg-black/50 border border-white/10 rounded-xl px-4 py-3 text-white shadow-[inset_0_1px_3px_rgba(0,0,0,0.5)] hover:border-white/20 focus:outline-none focus:border-cyan-400 focus:ring-2 focus:ring-cyan-400/25 focus:shadow-[0_0_16px_rgba(34,211,238,0.18)] transition-[border-color,box-shadow]";
const HANDLE_FIELD =
  "flex items-center gap-1 bg-black/50 border border-white/10 rounded-xl px-3 py-2.5 shadow-[inset_0_1px_3px_rgba(0,0,0,0.5)] focus-within:border-[#39FF14] focus-within:ring-2 focus-within:ring-[#39FF14]/25 focus-within:shadow-[0_0_16px_rgba(57,255,20,0.18)] transition-[border-color,box-shadow]";
const ERROR_BOX = "flex items-start gap-2 bg-red-500/10 border border-red-400/30 rounded-xl px-3.5 py-3 shadow-[0_0_14px_rgba(239,68,68,0.1)]";
const SUCCESS_BOX = "flex items-start gap-2 bg-[#39FF14]/10 border border-[#39FF14]/30 rounded-xl px-3.5 py-3 shadow-[0_0_14px_rgba(57,255,20,0.12)]";

// --- Foil edge: the thin lit strip along a card's top (same family as the
// Polls and Games cards). Static — no animation.
const FOIL_TONES = {
  green: "via-[#39FF14]/70",
  cyan: "via-cyan-300/60",
  amber: "via-amber-300/70",
} as const;

function FoilEdge({ tone = "green" }: { tone?: keyof typeof FOIL_TONES }) {
  return (
    <span
      aria-hidden="true"
      className={`pointer-events-none absolute top-0 inset-x-6 h-px bg-gradient-to-r from-transparent ${FOIL_TONES[tone]} to-transparent`}
    />
  );
}

function IconTile({ children }: { children: React.ReactNode }) {
  return (
    <span aria-hidden="true" className="inline-flex w-8 h-8 rounded-lg bg-gradient-to-br from-[#39FF14]/15 to-cyan-400/10 border border-[#39FF14]/25 items-center justify-center shrink-0">
      {children}
    </span>
  );
}

function PanelHeading({
  icon,
  tone,
  children,
}: {
  icon: React.ReactNode;
  tone: "green" | "cyan";
  children: React.ReactNode;
}) {
  const tile =
    tone === "green"
      ? "bg-[#39FF14]/10 border-[#39FF14]/25"
      : "bg-cyan-400/10 border-cyan-400/25";
  return (
    <div className="flex items-center gap-2.5 mb-5">
      <span className={`inline-flex w-7 h-7 rounded-lg border items-center justify-center shrink-0 ${tile}`}>
        {icon}
      </span>
      <h3 className="text-base font-black uppercase tracking-tight">{children}</h3>
    </div>
  );
}

/** "Locked" chip inside a read-only field so it can't be mistaken for editable. */
function LockedTag() {
  return (
    <span aria-hidden="true" className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[9px] font-black tracking-widest uppercase text-white/45 bg-white/5 border border-white/10">
      <Lock size={9} />
      Locked
    </span>
  );
}

function AccountSkeleton() {
  // Shimmer blocks are contained so their running animation can't make
  // other backdrop-blur cards repaint.
  return (
    <main className="flex-1 flex flex-col bg-[radial-gradient(circle_at_top,_rgba(57,255,20,0.06)_0%,_rgba(14,17,23,1)_60%)] text-[#FAFAFA] px-4 md:px-6 xl:px-12 py-5">
      <Skeleton className="h-5 w-40 rounded mb-6" />
      <div className="max-w-3xl [contain:paint]">
        <div className="flex items-center gap-4 mb-7">
          <div className="w-12 h-12 md:w-14 md:h-14 rounded-2xl border border-[#39FF14]/20 bg-[#39FF14]/5" />
          <div className="flex-1">
            <Skeleton className="h-8 w-24 rounded mb-2" />
            <Skeleton className="h-4 w-64 max-w-full rounded" />
          </div>
        </div>
        {/* Member card */}
        <div className="relative mb-6 rounded-2xl border border-[#39FF14]/20 bg-white/5 flex items-stretch overflow-hidden">
          <FoilEdge />
          <div className="flex-1 flex items-center gap-4 p-4 md:p-5">
            <Skeleton className="w-16 h-16 rounded-full shrink-0" />
            <div className="flex-1 min-w-0">
              <Skeleton className="h-4 w-20 rounded-full mb-2" />
              <Skeleton className="h-6 w-40 max-w-full rounded mb-2" />
              <Skeleton className="h-4 w-32 max-w-full rounded" />
            </div>
          </div>
          <div className="w-20 sm:w-24 border-l border-dashed border-white/15 bg-black/20 flex items-center justify-center">
            <Skeleton className="h-8 w-10 rounded" />
          </div>
        </div>
        <div className="flex flex-col gap-4 mb-8">
          <Skeleton className="h-36 rounded-2xl" />
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <Skeleton className="h-40 rounded-2xl" />
            <Skeleton className="h-40 rounded-2xl" />
          </div>
        </div>
        <div className="flex items-center gap-3 mb-4">
          <Skeleton className="h-3 w-20 rounded" />
          <span className="flex-1 h-px bg-gradient-to-r from-[#39FF14]/30 via-white/10 to-transparent" />
        </div>
        {[0, 1].map((i) => (
          <div key={i} className="mb-4 rounded-2xl bg-white/5 border border-white/10 p-4 flex items-center gap-3">
            <Skeleton className="w-8 h-8 rounded-lg shrink-0" />
            <div className="flex-1">
              <Skeleton className="h-4 w-40 max-w-full rounded mb-1.5" />
              <Skeleton className="h-3 w-52 max-w-full rounded" />
            </div>
          </div>
        ))}
      </div>
    </main>
  );
}
