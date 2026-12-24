"use client";

import { useState, useEffect, useMemo } from "react";
import Link, { useRouter } from "@/lib/groups/nav";
import { codeHere, OWN_LOGIN } from "@/lib/groups/here";
import { siteAddress } from "@/lib/groups/ask-site";
import GroupRows from "@/components/groups/GroupRows";
import { UserCircle, Save, Lock, ChevronRight, Wallet, Settings, BookOpen, KeyRound, IdCard, AlertTriangle, CheckCircle2 } from "lucide-react";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";
import { validatePassword } from "@/lib/validation";
import { hostHere } from "@/lib/groups/settings";
import { fallbackPlayerName, renameHint } from "@/lib/player-name-claims";
import { emitProfileUpdated } from "@/lib/profile-events";
import { profileSlug } from "@/lib/registered-players";
import { type HistoricalGame } from "@/lib/historical-games";
import { getEffectiveHistoricalGames, fetchEffectiveGamesOrThrow, hasGameStoreCache } from "@/lib/game-store";
import NotificationSettings from "@/components/NotificationSettings";
import { unregisterThisBrowser } from "@/lib/web-push-client";
import { normaliseHandle, PROVIDER_LABEL, type PaymentHandles, type PaymentProvider } from "@/lib/payment-links";
import { clearRegisteredPlayersCache } from "@/lib/registered-players";
import { refreshSharedDataSafely } from "@/lib/refresh-shared-data";
import BackLink from "@/components/BackLink";
import { askToConfirm, logOutQuestion } from "@/components/ConfirmDialog";
import { hasNoRealEmail } from "@/lib/no-email";
import LoadErrorNotice from "@/components/LoadErrorNotice";
import { useMyBalance } from "@/lib/use-my-balance";
import CollapsibleSection from "@/components/CollapsibleSection";
import DeleteAccountSection from "@/components/DeleteAccountSection";
import DownloadMyDataSection from "@/components/DownloadMyDataSection";
import { accountPlayerKeys } from "@/lib/account-roster-keys";
import { escapeIlike } from "@/lib/sql-escape";
import { AccountSkeleton } from "./_components/AccountSkeleton";
import MemberDashboard from "./_components/MemberDashboard";
import SessionCard from "./_components/SessionCard";
import { FoilEdge, IconTile, PanelHeading, LockedTag, LABEL, HINT, LOCKED_INPUT, CYAN_INPUT, HANDLE_FIELD, ERROR_BOX, SUCCESS_BOX } from "./_components/cardChrome";
import { NO_SIGNAL, plainError } from "@/lib/plain-error";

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

  // A failed read shows "couldn't load" with a retry, never guessed data.
  const [profileFailed, setProfileFailed] = useState(false);
  const [gamesFailed, setGamesFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let cancelled = false;
    const sb = createSupabaseBrowserClient();
    // Strict: the fail-soft read would count sessions from the seed games.
    fetchEffectiveGamesOrThrow(sb)
      .then((res) => {
        if (cancelled) return;
        setGames(res);
        setGamesLoaded(true);
        setGamesFailed(false);
      })
      .catch((err) => {
        console.error("[account] games load failed", err);
        if (!cancelled) setGamesFailed(true);
      });
    return () => { cancelled = true; };
  }, [attempt]);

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
  // the page knows the ordering before AccountBalance mounts, then handed to it.
  const balance = useMyBalance(user?.id ?? null);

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
          router.replace(`/login?next=${encodeURIComponent(siteAddress(`/account${window.location.hash}`))}`);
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
          .setHeader(...OWN_LOGIN)
          .single();

        if (error && error.code !== "PGRST116") {
          console.error("[account] profile load failed", error);
          setProfileFailed(true);
          return;
        }
        setProfileFailed(false);

        if (error) {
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
        } else if (userProfile?.player_name) {
          // In another group you can go by another name.
          if (codeHere()) userProfile.player_name = (await accountPlayerKeys(supabase, data.user.id)).playerName ?? userProfile.player_name;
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
          const [{ data: playerRow, error: playerError }, acct] = await Promise.all([
            supabase
              .from("players")
              .select("avatar_url")
              .ilike("name", escapeIlike(nameForAvatar))
              .maybeSingle(),
            accountPlayerKeys(supabase, data.user.id),
          ]);
          setAvatarUrl(playerRow?.avatar_url ?? null);
          // A failed roster read is "unknown", not "not on the roster".
          setRosterRow(playerError ? null : Boolean(playerRow));
          setKeys(acct.keys);
        } else {
          setRosterRow(false);
          setKeys([]);
        }
      } catch (err) {
        console.error("[account] load failed", err);
        setProfileFailed(true);
      } finally {
        setLoading(false);
      }
    };

    load();
  }, [supabase, router, attempt]);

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
        setPwError(plainError(verifyError, "") === NO_SIGNAL ? NO_SIGNAL : "Current password is incorrect.");
        setPwSaving(false);
        return;
      }

      const { error: updateError } = await supabase.auth.updateUser({
        password: newPassword,
      });

      if (updateError) {
        setPwError(plainError(updateError, "Your password didn't change. Try again."));
        setPwSaving(false);
        return;
      }

      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
      setPwSuccess("Password updated.");
      setTimeout(() => setPwSuccess(""), 3000);
    } catch (err) {
      setPwError(plainError(err, "Your password didn't change. Try again."));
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
    // Saving a form that never loaded would blank the stored handles.
    if (!user || profileFailed) return;
    setPmError("");
    setPmSuccess("");

    const toCheck: { value: string; provider: PaymentProvider }[] = [
      { value: monzoHandle, provider: "monzo" },
      { value: paypalHandle, provider: "paypal" },
    ];
    for (const f of toCheck) {
      if (!f.value.trim()) continue;
      if (normaliseHandle(f.value, f.provider) === null) {
        setPmError(`That doesn't look like a ${PROVIDER_LABEL[f.provider]} name. Type just the name, or paste your ${f.provider}.me link.`);
        return;
      }
    }

    setPmSaving(true);
    try {
      const update: Partial<PaymentHandles> & { updated_at: string } = {
        monzo: monzoHandle.trim() ? normaliseHandle(monzoHandle, "monzo") : null,
        paypal: paypalHandle.trim() ? normaliseHandle(paypalHandle, "paypal") : null,
        updated_at: new Date().toISOString(),
      };
      // The DB columns are snake_case; the in-memory shape is camelCase.
      const { data: saved, error } = await supabase
        .from("users")
        .update({
          monzo_handle: update.monzo,
          paypal_handle: update.paypal,
          updated_at: update.updated_at,
        })
        .eq("user_id", user.id)
        .select("user_id");
      if (error) {
        // The most likely failure is the migration not being applied yet.
        // That's a Toby-only, pre-launch state, so don't name it to a
        // player — log the real reason for whoever's debugging, and show
        // everyone else the same friendly message either way.
        const msg = error.message || "Couldn't save those. Try again.";
        const looksLikeMissingColumn = /column .* does not exist/i.test(msg);
        if (looksLikeMissingColumn) console.error("[account] payment handle columns missing:", msg);
        setPmError(
          looksLikeMissingColumn
            ? `That didn't save. Try again, and tell ${hostHere()} if it keeps happening.`
            : plainError(msg, "Couldn't save those. Try again."),
        );
        return;
      }
      // The database doesn't call it an error when it changes nothing.
      if (!saved?.length) {
        setPmError("That didn't save. Log out and back in, then try again.");
        return;
      }
      setMonzoHandle(update.monzo ?? "");
      setPaypalHandle(update.paypal ?? "");
      setPmSuccess(update.monzo || update.paypal ? "Saved. People can pay you with a tap." : "Saved. Your payment details are gone.");
      setTimeout(() => setPmSuccess(""), 3000);
    } catch (err) {
      setPmError(plainError(err, "Couldn't save those. Try again."));
    } finally {
      setPmSaving(false);
    }
  };

  const handleLogout = async () => {
    if (!(await askToConfirm(logOutQuestion(user?.email)))) return;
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
  // Came in with an invite: no email or password of their own.
  const linkOnly = hasNoRealEmail(user.email);
  const memberSince = user.created_at
    ? new Date(user.created_at).toLocaleDateString("en-GB", {
        year: "numeric", month: "long", day: "numeric",
      })
    : "N/A";

  return (
    <main className="flex-1 flex flex-col md:min-h-0 md:overflow-auto bg-[radial-gradient(circle_at_top,_rgba(57,255,20,0.06)_0%,_rgba(14,17,23,1)_60%)] text-[#FAFAFA] px-4 md:px-6 xl:px-12 py-5">
      <BackLink fallbackHref="/" fallbackLabel="Home" className="mb-6" />

      <div className="max-w-3xl">
        {/* Header: a glowing badge + gradient title, same family as Polls/Games. */}
        <header className="flex items-center gap-4 mb-7 animate-fade-up">
          <div className="relative shrink-0 w-12 h-12 md:w-14 md:h-14 rounded-2xl bg-gradient-to-br from-[#39FF14]/20 via-[#39FF14]/5 to-cyan-400/15 border border-[#39FF14]/30 shadow-[0_0_24px_rgba(57,255,20,0.18)] flex items-center justify-center">
            <UserCircle className="text-[#39FF14] drop-shadow-[0_0_6px_rgba(57,255,20,0.6)]" size={24} aria-hidden="true" />
            <span aria-hidden="true" className="absolute -bottom-1 -right-1 w-5 h-5 rounded-full bg-[#0E1117] border border-[#39FF14]/40 text-xs leading-none text-[#39FF14] flex items-center justify-center">
              ♠
            </span>
          </div>
          <div className="min-w-0">
            <h1 className="text-3xl md:text-4xl font-black tracking-tight uppercase leading-none bg-gradient-to-r from-white via-white to-[#39FF14] bg-clip-text text-transparent">
              Me
            </h1>
            <p className="text-white/60 text-sm md:text-base mt-1.5">Your next game, money and form</p>
          </div>
        </header>

        {profileFailed || gamesFailed ? (
          <LoadErrorNotice
            what={profileFailed ? "your account" : "your games"}
            className="mb-6"
            onRetry={() => {
              if (profileFailed) setLoading(true);
              setProfileFailed(false);
              setGamesFailed(false);
              setAttempt((n) => n + 1);
            }}
          />
        ) : (
        <MemberDashboard
          unlinked={unlinked}
          displayName={displayName}
          profileHref={profileHref}
          avatarUrl={avatarUrl}
          gamesLoaded={gamesLoaded}
          sessionCount={sessionCount}
          firstRun={firstRun}
          balance={balance}
          games={games}
          keys={keys}
        />
        )}

        {/* Settings divider: label + fading foil rule. */}
        <div className="flex items-center gap-3 mb-4">
          <div className="flex items-center gap-2 shrink-0">
            <Settings size={15} className="text-[#39FF14]/70" aria-hidden="true" />
            <h2 className="text-xs font-black tracking-tight text-white/65">Settings</h2>
          </div>
          <span aria-hidden="true" className="flex-1 h-px bg-gradient-to-r from-[#39FF14]/40 via-white/10 to-transparent" />
        </div>

        <CollapsibleSection
          title={linkOnly ? "Logging in" : "Your details"}
          icon={<IconTile><UserCircle className="text-[#39FF14]" size={16} /></IconTile>}
          subtitle={<span className="text-xs text-white/60">{linkOnly ? "Your name and how you get in" : "Your name, email and password"}</span>}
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
                  Player name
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
                <p id="player-name-hint" className={HINT}>{renameHint(hostHere())}</p>
              </div>

              {!linkOnly && (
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
                <p id="account-email-hint" className={HINT}>You can&apos;t change your email</p>
              </div>
              )}
            </div>
          </div>

          {linkOnly ? (
          <div className="relative overflow-hidden bg-black/30 border border-white/10 rounded-2xl p-4 md:p-5">
            <FoilEdge tone="cyan" />
            <PanelHeading icon={<KeyRound size={15} className="text-cyan-300" aria-hidden="true" />} tone="cyan">
              How you get in
            </PanelHeading>
            <p className="text-base text-white/80">
              {hostHere()} sent you a link, so there&apos;s no email or password to remember. This phone stays logged in.
            </p>
            <p className="mt-3 text-base text-white/60">
              Changed phone, or logged out by mistake? Ask {hostHere()} to send you a new link.
            </p>
          </div>
          ) : (
          /* Password */
          <form
            onSubmit={handleChangePassword}
            className="relative overflow-hidden bg-black/30 border border-white/10 rounded-2xl p-4 md:p-5 flex flex-col"
            noValidate
          >
            <FoilEdge tone="cyan" />
            <PanelHeading icon={<KeyRound size={15} className="text-cyan-300" aria-hidden="true" />} tone="cyan">
              Change your password
            </PanelHeading>

            <div className="space-y-4 flex-1">
              <div>
                <label htmlFor="account-current-password" className={LABEL}>
                  Current password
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
                  New password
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
                  New password again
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
              className="w-full min-h-11 bg-gradient-to-r from-cyan-400/25 to-cyan-400/10 hover:from-cyan-400/35 hover:to-cyan-400/20 border border-cyan-400/50 text-cyan-300 font-black text-base py-3 rounded-xl shadow-[0_0_14px_rgba(34,211,238,0.12)] hover:shadow-[0_0_22px_rgba(34,211,238,0.35)] transition-[background-color,box-shadow] disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2 mt-6"
            >
              <Lock size={16} aria-hidden="true" />
              {pwSaving ? "Saving…" : "Change it"}
            </button>
          </form>
          )}
        </div>
        </CollapsibleSection>

        {/* Payment handles — drives the one-tap pay buttons on each
            settlement row. All three providers are optional; the buttons
            only render for the ones we've got. */}
        <CollapsibleSection
          title="Getting paid"
          icon={<IconTile><Wallet className="text-[#39FF14]" size={16} /></IconTile>}
          subtitle={<span className="text-xs text-white/60">Your Monzo and PayPal</span>}
          className="mb-4"
        >
        <form
          onSubmit={handleSavePaymentHandles}
          className="flex flex-col"
          noValidate
        >
          <p className="mb-4 text-[15px] leading-snug text-white/70">
            Add your username or paste the whole link, and people get a button that pays you.
          </p>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {/* Each handle sits on a little "payment card" with the
                provider's own colour as its chip. */}
            <div className="relative overflow-hidden rounded-2xl border border-white/10 bg-[linear-gradient(135deg,rgba(255,79,64,0.10)_0%,rgba(0,0,0,0.3)_55%)] p-3.5">
              <span aria-hidden="true" className="pointer-events-none absolute top-0 inset-x-5 h-px bg-gradient-to-r from-transparent via-[#FF4F40]/60 to-transparent" />
              <div className="flex items-center gap-2 mb-2.5">
                <span aria-hidden="true" className="w-6 h-4 rounded-[4px] bg-gradient-to-br from-[#FF4F40] to-[#14233C] border border-white/20" />
                <label htmlFor="account-monzo-handle" className="text-sm font-bold text-white/85">
                  Monzo
                </label>
              </div>
              <div className={HANDLE_FIELD}>
                <span className="text-white/55 text-sm shrink-0 font-mono">monzo.me/</span>
                <input
                  id="account-monzo-handle"
                  type="text"
                  value={monzoHandle}
                  onChange={(e) => { setMonzoHandle(e.target.value); setPmError(""); }}
                  placeholder="username"
                  maxLength={200}
                  autoComplete="off"
                  autoCapitalize="none"
                  spellCheck={false}
                  className="flex-1 min-w-0 bg-transparent text-white font-semibold placeholder-white/50 focus:outline-none"
                />
              </div>
            </div>

            <div className="relative overflow-hidden rounded-2xl border border-white/10 bg-[linear-gradient(135deg,rgba(0,112,224,0.14)_0%,rgba(0,0,0,0.3)_55%)] p-3.5">
              <span aria-hidden="true" className="pointer-events-none absolute top-0 inset-x-5 h-px bg-gradient-to-r from-transparent via-[#3B9BFF]/60 to-transparent" />
              <div className="flex items-center gap-2 mb-2.5">
                <span aria-hidden="true" className="w-6 h-4 rounded-[4px] bg-gradient-to-br from-[#0070E0] to-[#003087] border border-white/20" />
                <label htmlFor="account-paypal-handle" className="text-sm font-bold text-white/85">
                  PayPal
                </label>
              </div>
              <div className={HANDLE_FIELD}>
                <span className="text-white/55 text-sm shrink-0 font-mono">paypal.me/</span>
                <input
                  id="account-paypal-handle"
                  type="text"
                  value={paypalHandle}
                  onChange={(e) => { setPaypalHandle(e.target.value); setPmError(""); }}
                  placeholder="username"
                  maxLength={200}
                  autoComplete="off"
                  autoCapitalize="none"
                  spellCheck={false}
                  className="flex-1 min-w-0 bg-transparent text-white font-semibold placeholder-white/50 focus:outline-none"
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
            disabled={pmSaving || profileFailed}
            className="w-full sm:w-auto sm:self-start min-h-11 bg-[#39FF14] hover:bg-[#5BFF3D] text-black font-black text-base py-3 px-6 rounded-xl shadow-[0_0_14px_rgba(57,255,20,0.3)] hover:shadow-[0_0_24px_rgba(57,255,20,0.6)] transition-[background-color,box-shadow] disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2 mt-5"
          >
            <Save size={16} aria-hidden="true" />
            {pmSaving ? "Saving..." : "Save"}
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
            <h2 className="text-lg font-black tracking-tight group-hover:text-[#39FF14] transition-colors">How it works</h2>
            <p className="text-sm text-white/60">
              A plain-English guide to voting, the live table, settling up and the stats.
            </p>
          </div>
          <ChevronRight size={18} className="text-white/55 group-hover:text-[#39FF14] group-hover:translate-x-0.5 transition-[color,transform] shrink-0" aria-hidden="true" />
        </Link>

        <Link
          href="/privacy"
          className="group mb-4 flex min-h-14 items-center gap-3 rounded-2xl border border-white/10 bg-white/5 px-4 py-3 transition-colors hover:border-cyan-400/50"
        >
          <Lock size={18} className="shrink-0 text-cyan-300" aria-hidden="true" />
          <span className="min-w-0 flex-1 font-bold">What the app knows about you</span>
          <ChevronRight size={18} className="shrink-0 text-white/55 transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
        </Link>

        <GroupRows userId={user.id} />

        {/* Session info + logout: a ticket with the member-since date and a
            tear-off stub holding the logout button. */}
        <SessionCard memberSince={memberSince} onLogout={handleLogout} />

        <DeleteAccountSection />
      </div>
    </main>
  );
}
