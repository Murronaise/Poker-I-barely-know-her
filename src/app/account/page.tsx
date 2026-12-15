"use client";

import { Skeleton } from "@/components/Skeleton";

import { useState, useEffect, useMemo } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { UserCircle, Save, LogOut, Lock, ChevronRight, BadgeCheck, Wallet, UserX, Settings, BookOpen } from "lucide-react";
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

  return (
    <main className="flex-1 flex flex-col md:min-h-0 md:overflow-auto bg-[radial-gradient(circle_at_top,_rgba(57,255,20,0.05)_0%,_rgba(14,17,23,1)_60%)] text-[#FAFAFA] px-4 md:px-6 xl:px-12 py-5">
      <BackLink fallbackHref="/" fallbackLabel="Dashboard" className="mb-6" />

      <div className="max-w-3xl">
        <div className="flex items-center gap-3 mb-8">
          <div className="p-2.5 bg-[#39FF14]/10 rounded-xl border border-[#39FF14]/20">
            <UserCircle className="text-[#39FF14]" size={22} />
          </div>
          <div>
            <h1 className="text-2xl md:text-4xl font-black tracking-tight uppercase leading-none">
              Me
            </h1>
            <p className="text-white/50 text-base mt-2">Your next game, money and form</p>
          </div>
        </div>

        {/* Your Profile — links the auth account to the historical player
            profile by name match. Encourages users to claim their stats. */}
        {unlinked && (
          <section
            aria-labelledby="unlinked-heading"
            className="bg-white/5 backdrop-blur-xl border border-yellow-400/30 rounded-2xl p-5 md:p-6 mb-6 animate-fade-up"
          >
            <div className="flex items-center gap-2 mb-2">
              <UserX size={18} className="text-yellow-400" aria-hidden="true" />
              <h2 id="unlinked-heading" className="text-lg font-black uppercase">Not linked to a player yet</h2>
            </div>
            <p className="text-sm text-white/60 max-w-xl">
              You&apos;re signed in, but there&apos;s no player called{" "}
              <span className="font-bold text-white">{originalName || playerName || "your name"}</span>{" "}
              on the roster, so there are no games to show. Ask Toby to add you as a player,
              or to rename your account if you already play under a different name.
            </p>
          </section>
        )}

        {!unlinked && profileHref && (
          <Link
            href={profileHref}
            className="block bg-white/5 backdrop-blur-xl border border-[#39FF14]/30 hover:border-[#39FF14]/60 rounded-2xl p-4 md:p-5 mb-6 group transition-colors"
          >
            <div className="flex items-center gap-4">
              <PlayerAvatar
                name={originalName || playerName}
                avatarUrl={avatarUrl}
                size={56}
                className="rounded-full border-2 border-[#39FF14]/40 shrink-0"
              />
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2 mb-1">
                  <span className="inline-flex items-center gap-1 text-xs font-black tracking-widest uppercase text-[#39FF14] bg-[#39FF14]/10 border border-[#39FF14]/30 rounded px-1.5 py-0.5">
                    <BadgeCheck size={10} />
                    Verified
                  </span>
                </div>
                <p className="text-lg md:text-xl font-black tracking-tight group-hover:text-[#39FF14] transition-colors truncate">
                  {originalName || playerName}
                </p>
                {gamesLoaded ? (
                  <p className="text-sm text-white/50">
                    {sessionCount > 0
                      ? `${sessionCount} session${sessionCount === 1 ? "" : "s"} on record`
                      : "No history yet — your stats will appear after your first session"}
                  </p>
                ) : (
                  <span className="mt-1 block h-4 w-44 rounded bg-white/10 animate-pulse" />
                )}
              </div>
              <span className="hidden sm:inline text-xs font-bold tracking-widest uppercase text-white/40 group-hover:text-[#39FF14] transition-colors shrink-0">
                Full profile
              </span>
              <ChevronRight size={18} className="text-white/40 group-hover:text-[#39FF14] transition-colors shrink-0" />
            </div>
          </Link>
        )}

        {/* Dashboard: next game + RSVP, running balance, recent form. A
            player with no games yet gets the welcome card instead of the
            (empty) money and form cards. */}
        {!unlinked && (
          <div className="flex flex-col gap-4 mb-8">
            {firstRun && (
              <WelcomeCard playerName={originalName || playerName} rsvpHref="#next-game" />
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

        <div className="flex items-center gap-2 mb-3">
          <Settings size={16} className="text-white/40" aria-hidden="true" />
          <h2 className="text-sm font-black tracking-widest uppercase text-white/50">Settings</h2>
        </div>

        <CollapsibleSection
          title="Profile & Password"
          icon={<UserCircle className="text-[#39FF14]" size={18} />}
          defaultOpen={unlinked}
          className="mb-4"
        >
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {/* Profile. Player names are locked (review A2): history, alerts
              and payments follow the name, so only Toby renames. */}
          <div className="bg-black/30 border border-white/5 rounded-xl p-5 flex flex-col">
            <h2 className="text-lg font-black uppercase mb-6">Profile</h2>

            <div className="space-y-4 flex-1">
              <div>
                <label htmlFor="account-player-name" className="block text-xs font-bold text-white/50 uppercase mb-2 tracking-widest">
                  Player Name
                </label>
                <input
                  id="account-player-name"
                  type="text"
                  value={playerName}
                  readOnly
                  aria-readonly="true"
                  aria-describedby="player-name-hint"
                  className="w-full bg-black/40 border border-white/10 rounded-lg px-4 py-3 text-white/50 cursor-not-allowed"
                />
                <p id="player-name-hint" className="text-xs text-white/60 mt-2">{RENAME_HINT}</p>
              </div>

              <div>
                <label htmlFor="account-email" className="block text-xs font-bold text-white/50 uppercase mb-2 tracking-widest">
                  Email
                </label>
                <input
                  id="account-email"
                  type="email"
                  value={user.email}
                  disabled
                  aria-describedby="account-email-hint"
                  className="w-full bg-black/40 border border-white/10 rounded-lg px-4 py-3 text-white/50 cursor-not-allowed"
                />
                <p id="account-email-hint" className="text-xs text-white/60 mt-2">Email cannot be changed</p>
              </div>
            </div>
          </div>

          {/* Password */}
          <form
            onSubmit={handleChangePassword}
            className="bg-black/30 border border-white/5 rounded-xl p-5 flex flex-col"
            noValidate
          >
            <h2 className="text-lg font-black uppercase mb-6">Change Password</h2>

            <div className="space-y-4 flex-1">
              <div>
                <label htmlFor="account-current-password" className="block text-xs font-bold text-white/50 uppercase mb-2 tracking-widest">
                  Current Password
                </label>
                <input
                  id="account-current-password"
                  type="password"
                  value={currentPassword}
                  onChange={(e) => { setCurrentPassword(e.target.value); setPwError(""); }}
                  autoComplete="current-password"
                  className="w-full bg-black/40 border border-white/10 rounded-lg px-4 py-3 text-white focus:outline-none focus:border-[#39FF14] focus:ring-1 focus:ring-[#39FF14]/50 transition-colors"
                />
              </div>
              <div>
                <label htmlFor="account-new-password" className="block text-xs font-bold text-white/50 uppercase mb-2 tracking-widest">
                  New Password
                </label>
                <input
                  id="account-new-password"
                  type="password"
                  value={newPassword}
                  onChange={(e) => { setNewPassword(e.target.value); setPwError(""); }}
                  autoComplete="new-password"
                  className="w-full bg-black/40 border border-white/10 rounded-lg px-4 py-3 text-white focus:outline-none focus:border-[#39FF14] focus:ring-1 focus:ring-[#39FF14]/50 transition-colors"
                />
              </div>
              <div>
                <label htmlFor="account-confirm-password" className="block text-xs font-bold text-white/50 uppercase mb-2 tracking-widest">
                  Confirm New Password
                </label>
                <input
                  id="account-confirm-password"
                  type="password"
                  value={confirmPassword}
                  onChange={(e) => { setConfirmPassword(e.target.value); setPwError(""); }}
                  autoComplete="new-password"
                  className="w-full bg-black/40 border border-white/10 rounded-lg px-4 py-3 text-white focus:outline-none focus:border-[#39FF14] focus:ring-1 focus:ring-[#39FF14]/50 transition-colors"
                />
              </div>

              {pwError && (
                <div role="alert" aria-live="polite" className="bg-red-400/10 border border-red-400/30 rounded-lg px-4 py-3">
                  <p className="text-sm font-semibold text-red-400">{pwError}</p>
                </div>
              )}

              {pwSuccess && (
                <div className="bg-[#39FF14]/10 border border-[#39FF14]/30 rounded-lg px-4 py-3">
                  <p className="text-sm font-semibold text-[#39FF14]">{pwSuccess}</p>
                </div>
              )}
            </div>

            <button
              type="submit"
              disabled={pwSaving}
              className="w-full bg-cyan-400/20 hover:bg-cyan-400/30 border border-cyan-400/50 text-cyan-400 font-black uppercase text-sm py-3 rounded-lg transition-colors disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2 mt-6"
            >
              <Lock size={16} />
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
          icon={<Wallet className="text-[#39FF14]" size={18} />}
          className="mb-4"
        >
        <form
          onSubmit={handleSavePaymentHandles}
          className="flex flex-col"
          noValidate
        >
          <p className="text-xs text-white/40 mb-5">
            Settlement rows show a tap-to-pay button for each handle you fill in.
            Paste your username or the full link — we&apos;ll clean it up.
          </p>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label htmlFor="account-monzo-handle" className="block text-xs font-bold text-white/50 uppercase mb-2 tracking-widest">
                Monzo
              </label>
              <div className="flex items-center gap-2 bg-black/40 border border-white/10 rounded-lg px-3 py-2.5 focus-within:border-[#39FF14] focus-within:ring-1 focus-within:ring-[#39FF14]/50 transition-colors">
                <span className="text-white/45 text-sm shrink-0">monzo.me/</span>
                <input
                  id="account-monzo-handle"
                  type="text"
                  value={monzoHandle}
                  onChange={(e) => { setMonzoHandle(e.target.value); setPmError(""); }}
                  placeholder="handle"
                  maxLength={64}
                  autoComplete="off"
                  className="flex-1 bg-transparent text-white placeholder-white/30 focus:outline-none"
                />
              </div>
            </div>

            <div>
              <label htmlFor="account-paypal-handle" className="block text-xs font-bold text-white/50 uppercase mb-2 tracking-widest">
                PayPal
              </label>
              <div className="flex items-center gap-2 bg-black/40 border border-white/10 rounded-lg px-3 py-2.5 focus-within:border-[#39FF14] focus-within:ring-1 focus-within:ring-[#39FF14]/50 transition-colors">
                <span className="text-white/45 text-sm shrink-0">paypal.me/</span>
                <input
                  id="account-paypal-handle"
                  type="text"
                  value={paypalHandle}
                  onChange={(e) => { setPaypalHandle(e.target.value); setPmError(""); }}
                  placeholder="handle"
                  maxLength={64}
                  autoComplete="off"
                  className="flex-1 bg-transparent text-white placeholder-white/30 focus:outline-none"
                />
              </div>
            </div>
          </div>

          {pmError && (
            <div role="alert" aria-live="polite" className="bg-red-400/10 border border-red-400/30 rounded-lg px-4 py-3 mt-4">
              <p className="text-sm font-semibold text-red-400">{pmError}</p>
            </div>
          )}
          {pmSuccess && (
            <div className="bg-[#39FF14]/10 border border-[#39FF14]/30 rounded-lg px-4 py-3 mt-4">
              <p className="text-sm font-semibold text-[#39FF14]">{pmSuccess}</p>
            </div>
          )}

          <button
            type="submit"
            disabled={pmSaving}
            className="w-full sm:w-auto sm:self-start bg-[#39FF14]/20 hover:bg-[#39FF14]/30 border border-[#39FF14]/50 text-[#39FF14] font-black uppercase text-sm py-3 px-6 rounded-lg transition-colors disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2 mt-6"
          >
            <Save size={16} />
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
          className="mb-4 flex items-center gap-4 bg-white/5 backdrop-blur-xl border border-white/10 hover:border-[#39FF14]/40 hover:shadow-[0_0_20px_rgba(57,255,20,0.25)] rounded-2xl p-5 transition-all"
        >
          <div className="p-2.5 bg-[#39FF14]/10 rounded-xl border border-[#39FF14]/20 shrink-0">
            <BookOpen className="text-[#39FF14]" size={20} aria-hidden="true" />
          </div>
          <div className="min-w-0 flex-1">
            <h2 className="text-lg font-black uppercase">How it works</h2>
            <p className="text-sm text-white/60">
              A plain-English guide to voting, the live table, settling up and the stats.
            </p>
          </div>
          <ChevronRight size={18} className="text-white/40 shrink-0" aria-hidden="true" />
        </Link>

        {/* Session info + logout */}
        <div className="bg-white/5 backdrop-blur-xl border border-white/10 rounded-2xl p-6 mt-6">
          <h2 className="text-lg font-black uppercase mb-6">Session</h2>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 items-end">
            <div>
              <p className="text-xs font-bold text-white/50 uppercase tracking-widest mb-2">Status</p>
              <div className="bg-black/40 border border-white/10 rounded-lg px-4 py-3">
                <span className="text-[#39FF14] font-bold">Active</span>
              </div>
            </div>
            <div>
              <p className="text-xs font-bold text-white/50 uppercase tracking-widest mb-2">Member Since</p>
              <div className="bg-black/40 border border-white/10 rounded-lg px-4 py-3">
                <span className="text-white/70 font-semibold">
                  {user.created_at ? new Date(user.created_at).toLocaleDateString("en-GB", {
                    year: "numeric", month: "long", day: "numeric",
                  }) : "N/A"}
                </span>
              </div>
            </div>
            <button
              onClick={handleLogout}
              className="bg-red-500/20 hover:bg-red-500/30 border border-red-500/50 text-red-400 font-black uppercase text-sm py-3 rounded-lg transition-colors flex items-center justify-center gap-2"
            >
              <LogOut size={16} />
              Logout
            </button>
          </div>
        </div>

        <DeleteAccountSection />
      </div>
    </main>
  );
}

function AccountSkeleton() {
  return (
    <main className="flex-1 flex flex-col bg-[radial-gradient(circle_at_top,_rgba(57,255,20,0.05)_0%,_rgba(14,17,23,1)_60%)] text-[#FAFAFA] px-4 md:px-6 xl:px-12 py-5">
      <Skeleton className="h-5 w-40 rounded mb-6" />
      <div className="max-w-3xl">
        <div className="flex items-center gap-3 mb-8">
          <Skeleton className="w-11 h-11 rounded-xl" />
          <div className="flex-1">
            <Skeleton className="h-8 w-64 rounded mb-2" />
            <Skeleton className="h-4 w-80 rounded" />
          </div>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {[0, 1].map((i) => (
            <div key={i} className="bg-white/5 border border-white/10 rounded-2xl p-6 h-80">
              <Skeleton className="h-5 w-32 rounded mb-6" />
              <div className="space-y-4">
                <Skeleton className="h-12 rounded-lg" />
                <Skeleton className="h-12 rounded-lg" />
                <Skeleton className="h-12 rounded-lg" />
              </div>
            </div>
          ))}
        </div>
      </div>
    </main>
  );
}
