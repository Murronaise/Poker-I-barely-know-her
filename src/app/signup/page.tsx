"use client";

import { askSite } from "@/lib/groups/ask-site";
import { useState, useEffect, useMemo } from "react";
import Link, { useRouter } from "@/lib/groups/nav";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";
import { BadgeCheck, Info, Eye, EyeOff, X, KeyRound } from "@/components/icons";
import {
  ClubDoor,
  DoorLoading,
  DoorFooterLink,
  doorInputClass,
  doorLabelClass,
  doorPrimaryClass,
  doorRevealButtonClass,
} from "@/app/(auth)/_components/ClubDoor";
import KeyTag from "./KeyTag";
import {
  validateEmail,
  validatePassword,
  validatePlayerName,
  PLAYER_NAME_MAX,
} from "@/lib/validation";
import { type HistoricalGame } from "@/lib/historical-games";
import { getEffectiveHistoricalGames, fetchEffectiveGames } from "@/lib/game-store";
import { escapeIlike } from "@/lib/sql-escape";
import { loadRegisteredPlayers } from "@/lib/registered-players";
import { findNearMissName } from "@/lib/name-similarity";
import { safeNext } from "@/lib/safe-next";
import { useIsMounted } from "@/lib/use-hydration";
import { plainError } from "@/lib/plain-error";

// Whoever has the name may never have been in: a host can answer for someone who
// hasn't joined yet, and that keeps their name for them.
const NAME_TAKEN = "That name's already taken. If it's you, ask Toby to send you your link. If not, pick a different name.";

export default function SignupPage() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [playerName, setPlayerName] = useState("");
  const [error, setError] = useState("");
  const [confirmationSent, setConfirmationSent] = useState(false);
  const [loading, setLoading] = useState(false);
  const [authChecked, setAuthChecked] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [dismissedNearMiss, setDismissedNearMiss] = useState<string | null>(null);
  // Where they were headed before signing up (?next=), such as the night they were voting on.
  const [next, setNext] = useState<string | null>(null);
  const router = useRouter();
  const supabase = createSupabaseBrowserClient();

  // Dynamic state for effective games (initialized to sync local overlays + seed)
  const mounted = useIsMounted();
  const [latest, setGames] = useState<HistoricalGame[]>(() => getEffectiveHistoricalGames());
  const games = useMemo(() => (mounted ? latest : getEffectiveHistoricalGames(true)), [mounted, latest]);

  // Load latest effective games asynchronously on mount
  useEffect(() => {
    let cancelled = false;
    fetchEffectiveGames(supabase).then((res) => {
      if (!cancelled) setGames(res);
    });
    return () => { cancelled = true; };
  }, [supabase]);

  // Names already claimed by a real account (not just game history) — used
  // for the near-miss nudge below, so a near-typo of a registered-but-new
  // (zero-games) account still gets flagged.
  const [registeredNames, setRegisteredNames] = useState<string[]>([]);
  useEffect(() => {
    let cancelled = false;
    loadRegisteredPlayers(supabase).then((map) => {
      if (!cancelled) setRegisteredNames(Array.from(map.values()));
    });
    return () => { cancelled = true; };
  }, [supabase]);

  // Pre-compute the set of player names that show up in historical games so
  // we can tell the user "we found X sessions for that name" before they
  // commit to the signup.
  const historicalPlayerNames = useMemo(() => {
    const set = new Set<string>();
    for (const g of games) {
      for (const p of g.players) set.add(p.name.toLowerCase());
    }
    return set;
  }, [games]);

  const trimmedName = playerName.trim();
  const historicalSessions = useMemo(() => {
    if (!trimmedName) return 0;
    const lower = trimmedName.toLowerCase();
    return games.filter((g) =>
      g.players.some((p) => p.name.toLowerCase() === lower),
    ).length;
  }, [trimmedName, games]);
  const nameHasHistory = trimmedName.length >= 2 && historicalPlayerNames.has(trimmedName.toLowerCase());

  // All known existing names, in their original casing, for the near-miss
  // nudge below (combines game history and registered-but-maybe-historyless
  // accounts, since both are "a real person who might be this user").
  const allKnownNames = useMemo(() => {
    const seen = new Set<string>();
    const out: string[] = [];
    for (const g of games) {
      for (const p of g.players) {
        const lower = p.name.toLowerCase();
        if (!seen.has(lower)) {
          seen.add(lower);
          out.push(p.name);
        }
      }
    }
    for (const name of registeredNames) {
      const lower = name.toLowerCase();
      if (!seen.has(lower)) {
        seen.add(lower);
        out.push(name);
      }
    }
    return out;
  }, [games, registeredNames]);

  const exactRegisteredMatch = useMemo(
    () => registeredNames.some((n) => n.toLowerCase() === trimmedName.toLowerCase()),
    [registeredNames, trimmedName],
  );

  // Soft, advisory-only nudge for a near-miss typo of an existing name (E11).
  // Never fires when we already have an exact match elsewhere (nameHasHistory
  // or a registered account with that exact name) — those are different,
  // already-handled cases.
  const nearMissName = useMemo(() => {
    if (!trimmedName || nameHasHistory || exactRegisteredMatch) return null;
    return findNearMissName(trimmedName, allKnownNames);
  }, [trimmedName, nameHasHistory, exactRegisteredMatch, allKnownNames]);

  const showNearMissNudge = nearMissName !== null && nearMissName !== dismissedNearMiss;

  // If a logged-in user lands here, send them home — signup makes no sense.
  useEffect(() => {
    supabase.auth.getUser().then(({ data }) => {
      if (data.user) {
        router.replace("/");
      } else {
        setNext(new URLSearchParams(window.location.search).get("next"));
        setAuthChecked(true);
      }
    });
  }, [supabase, router]);

  const handleSignup = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setLoading(true);

    try {
      const trimmedName = playerName.trim();

      const nameError = validatePlayerName(trimmedName);
      if (nameError) {
        setError(nameError);
        setLoading(false);
        return;
      }

      const emailError = validateEmail(email);
      if (emailError) {
        setError(emailError);
        setLoading(false);
        return;
      }

      const passwordError = validatePassword(password);
      if (passwordError) {
        setError(passwordError);
        setLoading(false);
        return;
      }

      // Pre-check name uniqueness so we don't create an auth user only to
      // discover the name is taken. (A DB unique constraint is the real
      // guarantee — this just avoids the wasted signup in the common case.)
      const { data: existingPlayer } = await supabase
        .from("user_directory")
        .select("user_id")
        .ilike("player_name", escapeIlike(trimmedName))
        .maybeSingle();

      if (existingPlayer) {
        setError(NAME_TAKEN);
        setLoading(false);
        return;
      }

      // The DB trigger on auth.users will create the matching row in `users`
      // using player_name from raw_user_meta_data, so signup is atomic — no
      // orphan auth users on profile-insert failure.
      const { data, error: signupError } = await supabase.auth.signUp({
        email: email.trim(),
        password,
        options: {
          emailRedirectTo: `${window.location.origin}/login`,
          data: {
            player_name: trimmedName,
          },
        },
      });

      if (signupError) {
        // The pre-check can lose a race against another concurrent signup;
        // in that case Postgres throws a unique-constraint error that
        // Supabase surfaces as "duplicate key value" / 23505. Translate it
        // into something the user can act on.
        const raw = signupError.message ?? "";
        const isDuplicateName =
          raw.toLowerCase().includes("duplicate") &&
          raw.toLowerCase().includes("player_name");
        setError(
          isDuplicateName
            ? NAME_TAKEN
            : plainError(raw, "That didn't work. Please try again."),
        );
        setLoading(false);
        return;
      }

      if (!data.user) {
        setError("That didn't work. Try again.");
        setLoading(false);
        return;
      }

      // Supabase returns no session when email confirmation is required.
      // Show the "check your inbox" view rather than dropping the user at a
      // login page that would just reject them.
      // An email that already has an account gets a made-up answer with nothing behind it, and no email is sent.
      if (!data.session && data.user.identities?.length === 0) {
        setError("There's already an account with that email. Log in instead.");
        setLoading(false);
        return;
      }

      if (!data.session) {
        setConfirmationSent(true);
        setLoading(false);
        return;
      }

      // Best-effort, fire-and-forget: alerts Toby if this name matches a
      // real player's existing game history (backlog A3). Never blocks
      // navigation — a failed check just means no alert, nothing else.
      askSite("/api/signup/check-existing-player", { method: "POST" }).catch(() => {});

      // Back to what they were in the middle of, such as a vote. Otherwise land
      // on /account, not Home, so a brand-new signup actually sees the
      // WelcomeCard (E11) instead of the general dashboard.
      router.push(next ? safeNext(next, window.location.origin) : "/account");
      router.refresh();
    } catch (err) {
      const errorMsg = plainError(err, "That didn't work. Please try again.");
      setError(errorMsg);
      setLoading(false);
    }
  };

  if (!authChecked) {
    return <DoorLoading />;
  }

  return (
    <ClubDoor
      backHref="/"
      backLabel="Back to Home"
      plaque={confirmationSent ? "Your key's in the post" : "New member"}
      title={confirmationSent ? "Check your email" : "Create your account"}
      subtitle={confirmationSent ? "We sent you a confirmation link" : "Join the game and see your nights"}
      emblem={confirmationSent ? "mail" : "key"}
      slot={confirmationSent ? "Check the letterbox" : "Get your key cut"}
      footer={
        !confirmationSent ? (
          <DoorFooterLink
            prompt="Already have an account?"
            href={next ? `/login?next=${encodeURIComponent(next)}` : "/login"}
            cta="Log in"
          />
        ) : undefined
      }
    >
      {confirmationSent ? (
        <div className="space-y-4 text-center">
          <p className="text-white/70 text-sm leading-relaxed">
            We&apos;ve sent a confirmation link to <span className="font-bold text-white break-all">{email}</span>. Click the link to activate your account, then log in.
          </p>
          <Link href="/login" className={`${doorPrimaryClass} !mt-5`}>
            Log in
          </Link>
        </div>
      ) : (
        <form onSubmit={handleSignup} className="space-y-4" noValidate>
          <KeyTag name={trimmedName} />

          <div>
            <label htmlFor="signup-player-name" className={doorLabelClass}>
              Player name
            </label>
            <input
              id="signup-player-name"
              type="text"
              value={playerName}
              onChange={(e) => { setPlayerName(e.target.value); setError(""); }}
              required
              maxLength={PLAYER_NAME_MAX}
              autoComplete="off"
              className={doorInputClass}
              placeholder="Your player name"
            />
            {trimmedName.length >= 2 && (
              nameHasHistory ? (
                <p className="mt-2 text-xs text-[#7DFF62] flex items-start gap-1.5">
                  <BadgeCheck size={12} className="mt-0.5 shrink-0" />
                  <span>Found {historicalSessions} night{historicalSessions === 1 ? "" : "s"} for &ldquo;{trimmedName}&rdquo;. Your stats will link automatically.</span>
                </p>
              ) : (
                <p className="mt-2 text-xs text-white/55 flex items-start gap-1.5">
                  <Info size={12} className="mt-0.5 shrink-0" />
                  <span>No history found for this name yet. Your stats will appear after your first night.</span>
                </p>
              )
            )}
            {showNearMissNudge && nearMissName && (
              <div className="mt-2 flex items-start justify-between gap-2 bg-amber-400/10 border border-amber-400/30 rounded-xl px-3 py-2">
                <p className="text-xs text-amber-400">
                  Did you mean &ldquo;{nearMissName}&rdquo;? If this is a new name, you can ignore this.
                </p>
                <button
                  type="button"
                  onClick={() => setDismissedNearMiss(nearMissName)}
                  aria-label="Dismiss suggestion"
                  className="shrink-0 h-5 w-5 flex items-center justify-center text-amber-400/60 hover:text-amber-400 transition-colors"
                >
                  <X size={14} />
                </button>
              </div>
            )}
          </div>

          <div>
            <label htmlFor="signup-email" className={doorLabelClass}>
              Email
            </label>
            <input
              id="signup-email"
              type="email"
              value={email}
              onChange={(e) => { setEmail(e.target.value); setError(""); }}
              required
              autoComplete="email"
              className={doorInputClass}
              placeholder="you@example.com"
            />
          </div>

          <div>
            <label htmlFor="signup-password" className={doorLabelClass}>
              Password
            </label>
            <div className="relative">
              <input
                id="signup-password"
                type={showPassword ? "text" : "password"}
                value={password}
                onChange={(e) => { setPassword(e.target.value); setError(""); }}
                required
                autoComplete="new-password"
                className={`${doorInputClass} pr-12`}
                placeholder="At least 8 chars, with a number"
              />
              <button
                type="button"
                onClick={() => setShowPassword((v) => !v)}
                aria-label={showPassword ? "Hide password" : "Show password"}
                className={doorRevealButtonClass}
              >
                {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
              </button>
            </div>
            <p className="text-sm text-white/60 mt-2">Min 8 characters with at least one letter and number</p>
          </div>

          {error && (
            <div role="alert" aria-live="polite" className="bg-red-400/10 border border-red-400/30 rounded-xl px-4 py-3">
              <p className="text-sm font-semibold text-red-400">{error}</p>
            </div>
          )}

          <button type="submit" disabled={loading} className={`${doorPrimaryClass} !mt-6`}>
            <KeyRound size={16} className="transition-transform group-hover:rotate-45" aria-hidden="true" />
            {loading ? "Creating it…" : "Create my account"}
          </button>
        </form>
      )}
    </ClubDoor>
  );
}
