"use client";

import { useState, useEffect, useMemo } from "react";
import { useRouter } from "@/lib/groups/nav";
import { codeHere, OWN_LOGIN } from "@/lib/groups/here";
import { siteAddress } from "@/lib/groups/ask-site";
import GroupRows from "@/components/groups/GroupRows";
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
import { askToConfirm, logOutQuestion } from "@/components/ConfirmDialog";
import { hasNoRealEmail } from "@/lib/no-email";
import LoadErrorNotice from "@/components/LoadErrorNotice";
import { useMyBalance } from "@/lib/use-my-balance";
import DeleteAccountSection from "@/components/DeleteAccountSection";
import DownloadMyDataSection from "@/components/DownloadMyDataSection";
import { accountPlayerKeys } from "@/lib/account-roster-keys";
import { escapeIlike } from "@/lib/sql-escape";
import { AccountSkeleton } from "./_components/AccountSkeleton";
import MemberDashboard from "./_components/MemberDashboard";
import MeCard from "./_components/MeCard";
import SoundSettings from "./_components/SoundSettings";
import { LockedTag, Said, LABEL, HINT, LOCKED_INPUT, HANDLE_FIELD } from "./_components/cardChrome";
import Fold from "@/components/vault/Fold";
import { FIELD, GO } from "@/components/vault/kit";
import Row, { Heading, ROW, RowWords } from "@/components/vault/Row";
import { Brass } from "@/components/icons";
import { yearOnHome } from "@/components/home/home-year";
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
  // The latest year with a night in it, as on Home's wall.
  const year = useMemo(() => {
    if (!keys || sessionCount === 0) return null;
    const { year: y, table } = yearOnHome(games, new Date());
    const mine = table.filter((p) => keys.includes(p.name.toLowerCase()));
    return mine.length ? { label: y === new Date().getFullYear() ? "this year" : `in ${y}`, pence: mine.reduce((n, p) => n + p.net, 0) } : null;
  }, [games, keys, sessionCount]);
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

  const shortSince = user.created_at ? new Date(user.created_at).getFullYear() : null;

  return (
    <main className="flex-1 bg-[#070909] text-white md:min-h-0 md:overflow-auto">
      <div className="mx-auto w-full max-w-[520px] pb-12">
        {profileFailed || gamesFailed ? (
          <div className="px-5 pb-6 pt-3">
            <h1 className="text-[26px] font-bold leading-tight">Me</h1>
            <LoadErrorNotice
              what={profileFailed ? "your account" : "your games"}
              className="mt-4"
              onRetry={() => {
                if (profileFailed) setLoading(true);
                setProfileFailed(false);
                setGamesFailed(false);
                setAttempt((n) => n + 1);
              }}
            />
          </div>
        ) : (
          <>
            <MeCard
              name={displayName}
              avatarUrl={avatarUrl}
              memberSince={shortSince ? String(shortSince) : "today"}
              photoHref={profileHref ? `${profileHref}?photo=1` : "/players"}
              year={year}
              monzo={normaliseHandle(monzoHandle, "monzo") ?? ""}
              paypal={normaliseHandle(paypalHandle, "paypal") ?? ""}
            />
            <MemberDashboard
              unlinked={unlinked}
              displayName={displayName}
              profileHref={profileHref}
              gamesLoaded={gamesLoaded}
              sessionCount={sessionCount}
              firstRun={firstRun}
              balance={balance}
              games={games}
              keys={keys}
            />
          </>
        )}

        <div className="px-5">
          <section aria-label="Your account" className="pt-9">
            <Heading>Your account</Heading>
            {!unlinked && profileHref && <Row icon="picture" title="Your player page" detail={sessionCount > 0 ? "Your stats, trophies and rivals" : "This fills in after your first night"} href={profileHref} />}

            {/* Player names are locked (review A2): history, alerts and payments follow the name, so only the host renames. */}
            <Fold icon="me" title={linkOnly ? "Logging in" : "Your details"} detail={linkOnly ? "Your name and how you get in" : "Your name, email and password"} open={unlinked}>
              <div className="space-y-5 pt-2">
                <div>
                  <label htmlFor="account-player-name" className={LABEL}>Player name</label>
                  <div className="relative">
                    <input id="account-player-name" type="text" value={playerName} readOnly aria-readonly="true" aria-describedby="player-name-hint" className={LOCKED_INPUT} />
                    <LockedTag />
                  </div>
                  <p id="player-name-hint" className={HINT}>{renameHint(hostHere())}</p>
                </div>
                {!linkOnly && (
                  <div>
                    <label htmlFor="account-email" className={LABEL}>Email</label>
                    <div className="relative">
                      <input id="account-email" type="email" value={user.email} disabled aria-describedby="account-email-hint" className={LOCKED_INPUT} />
                      <LockedTag />
                    </div>
                    <p id="account-email-hint" className={HINT}>You can&apos;t change your email</p>
                  </div>
                )}

                {linkOnly ? (
                  <div>
                    <h3 className="text-[17px] font-bold">How you get in</h3>
                    <p className={HINT}>{hostHere()} sent you a link, so there&apos;s no email or password to remember. This phone stays logged in.</p>
                    <p className={HINT}>Changed phone, or logged out by mistake? Ask {hostHere()} to send you a new link.</p>
                  </div>
                ) : (
                  <form onSubmit={handleChangePassword} className="space-y-4" noValidate>
                    <h3 className="pt-2 text-[17px] font-bold">Change your password</h3>
                    <div>
                      <label htmlFor="account-current-password" className={LABEL}>Current password</label>
                      <input id="account-current-password" type="password" value={currentPassword} onChange={(e) => { setCurrentPassword(e.target.value); setPwError(""); }} autoComplete="current-password" className={FIELD} />
                    </div>
                    <div>
                      <label htmlFor="account-new-password" className={LABEL}>New password</label>
                      <input id="account-new-password" type="password" value={newPassword} onChange={(e) => { setNewPassword(e.target.value); setPwError(""); }} autoComplete="new-password" className={FIELD} />
                    </div>
                    <div>
                      <label htmlFor="account-confirm-password" className={LABEL}>New password again</label>
                      <input id="account-confirm-password" type="password" value={confirmPassword} onChange={(e) => { setConfirmPassword(e.target.value); setPwError(""); }} autoComplete="new-password" className={FIELD} />
                    </div>
                    {pwError && <Said bad>{pwError}</Said>}
                    {pwSuccess && <Said>{pwSuccess}</Said>}
                    <button type="submit" disabled={pwSaving} className={`${GO} w-full`}>{pwSaving ? "Saving…" : "Change it"}</button>
                  </form>
                )}
              </div>
            </Fold>

            {/* Drives the buttons that pay you, beside what people owe. */}
            <Fold icon="wallet" title="Getting paid" detail="Your Monzo and PayPal" end={[monzoHandle && "Monzo", paypalHandle && "PayPal"].filter(Boolean).join(", ") || undefined} tone="plain">
              <form onSubmit={handleSavePaymentHandles} className="space-y-4" noValidate>
                <p className="text-[15px] leading-snug text-[#C9C4B8]">Add your username or paste the whole link, and people get a button that pays you.</p>
                {([["monzo", "Monzo", monzoHandle, setMonzoHandle], ["paypal", "PayPal", paypalHandle, setPaypalHandle]] as const).map(([key, label, value, set]) => (
                  <div key={key}>
                    <label htmlFor={`account-${key}-handle`} className={LABEL}>{label}</label>
                    <div className={HANDLE_FIELD}>
                      <span className="shrink-0 text-[#C9C4B8]">{key}.me/</span>
                      <input
                        id={`account-${key}-handle`}
                        type="text"
                        value={value}
                        onChange={(e) => { set(e.target.value); setPmError(""); }}
                        placeholder="username"
                        maxLength={200}
                        autoComplete="off"
                        autoCapitalize="none"
                        spellCheck={false}
                        className="min-h-11 min-w-0 flex-1 bg-transparent font-semibold text-white outline-none placeholder:text-white/50"
                      />
                    </div>
                  </div>
                ))}
                {pmError && <Said bad>{pmError}</Said>}
                {pmSuccess && <Said>{pmSuccess}</Said>}
                <button type="submit" disabled={pmSaving || profileFailed} className={`${GO} w-full`}>{pmSaving ? "Saving…" : "Save"}</button>
              </form>
            </Fold>

            <SoundSettings />
          </section>

          <NotificationSettings />

          <section aria-label="Help" className="pt-9">
            <Heading>Help</Heading>
            <Row icon="help" title="How it works" detail="The rules, what beats what, and how to use the app" href="/how-it-works" />
            <Row icon="new" title="What's new" detail="What's changed in the app lately" href="/changelog" />
            <Row icon="phone" title="Put it on your home screen" detail="So it opens like any other app" href="/install" />
          </section>

          <section aria-label="Your groups" className="pt-9">
            <Heading>Your groups</Heading>
            <GroupRows userId={user.id} />
          </section>

          <section aria-label="Your data" className="pt-9">
            <Heading>Your data</Heading>
            <DownloadMyDataSection />
            <Row icon="lock" title="What the app knows about you" detail="And who can see it" href="/privacy" />
            <button type="button" onClick={() => void handleLogout()} className={ROW}>
              <Brass name="leave" size={27} />
              <RowWords title="Log out" detail={`Member since ${memberSince}`} />
            </button>
            <DeleteAccountSection />
          </section>
        </div>
      </div>
    </main>
  );
}
