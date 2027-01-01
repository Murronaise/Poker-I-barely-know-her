"use client";

import { askSite } from "@/lib/groups/ask-site";
import { safeNext } from "@/lib/safe-next";
import { useState, useEffect } from "react";
import Link, { useRouter } from "@/lib/groups/nav";
import { useSearchParams } from "next/navigation";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";
import { Brass } from "@/components/icons";
import { WORDS } from "@/components/vault/kit";
import { openLoginDoor, readyLoginDoor } from "@/components/vault/login-door";
import { DoorLoading, DoorRoom, doorStyles as css } from "@/app/(auth)/_components/ClubDoor";
import PasteLink from "@/components/invite/PasteLink";
import { loginMessageFor } from "@/lib/login-messages";
import { markFreshLogin } from "@/components/PollLoginPrompt";
import {
  describeSignedOutVote,
  signedOutVoteFor,
  signedOutVotePath,
  type SignedOutVote,
} from "@/lib/signed-out-vote";
import { plainError } from "@/lib/plain-error";

function nextTarget(raw: string | null): string {
  return safeNext(raw, window.location.origin);
}

export default function LoginPage() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [letIn, setLetIn] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [authChecked, setAuthChecked] = useState(false);
  // An answer tapped on the polls page while signed out, waiting for this log-in.
  const [vote, setVote] = useState<SignedOutVote | null>(null);
  const router = useRouter();
  const searchParams = useSearchParams();
  const next = searchParams.get("next") ?? (vote ? signedOutVotePath(vote) : null);
  const supabase = createSupabaseBrowserClient();

  // Only a fixed set of known notices is ever shown (looked up by code), never
  // free text from the URL.
  const success = loginMessageFor(searchParams.get("message"));

  // If a logged-in user lands here, send them home rather than show a form
  // they don't need.
  useEffect(() => {
    supabase.auth.getUser().then(({ data }) => {
      const asked = searchParams.get("next");
      const waiting = signedOutVoteFor(asked);
      if (data.user) {
        router.replace(nextTarget(waiting ? signedOutVotePath(waiting) : asked));
      } else {
        setVote(waiting);
        setAuthChecked(true);
      }
    });
  }, [supabase, router, searchParams]);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setLoading(true);

    try {
      const { data, error: authError } = await supabase.auth.signInWithPassword({
        email: email.trim(),
        password,
      });

      if (authError) {
        setError(plainError(authError, "That didn't work. Please try again."));
        setLoading(false);
        return;
      }

      if (!data.session) {
        setError("That didn't work. Please try again.");
        setLoading(false);
        return;
      }

      // Tell the global poll prompt to check for an unresponded poll on
      // the next page load. Consumed exactly once. Not when they're off to
      // save a vote: they're about to see the whole calendar anyway.
      if (!vote) markFreshLogin();

      // Best-effort, fire-and-forget: catches the case signup's own call
      // missed (e.g. email confirmation was required, so this is this
      // account's first real session). Server-side idempotency means a
      // login that's already been checked does nothing (backlog A3).
      askSite("/api/signup/check-existing-player", { method: "POST" }).catch(() => {});

      // `replace` (not `push`) so the login page isn't in history, and skip
      // the manual `refresh()` — the Supabase auth listener already triggers
      // a re-render of server-component data on cookie change, and the
      // extra refresh occasionally double-renders the dashboard.
      if (!openLoginDoor()) setLetIn(true);
      router.replace(nextTarget(next));
    } catch (err) {
      const errorMsg = plainError(err, "That didn't work. Please try again.");
      setError(errorMsg);
      setLoading(false);
    }
  };

  if (!authChecked) {
    return <DoorLoading whole />;
  }

  const signup = next ? `/signup?next=${encodeURIComponent(next)}` : "/signup";
  const waiting = vote ? `Log in to save your ${describeSignedOutVote(vote)}` : null;
  return (
    <DoorRoom backHref="/" backLabel="Back to Home" whole>
      <form onSubmit={handleLogin} onFocus={readyLoginDoor} className={`${css.whole} ${letIn ? css.letIn : ""}`} noValidate>
        <h1 className="sr-only">Log in to vote and see your nights</h1>
        {error ? (
          <p id="login-error" role="alert" className={`${css.say} text-red-400`}>{error}</p>
        ) : success ? (
          <p role="status" className={`${css.say} text-[#7DFF62]`}>{success}</p>
        ) : (
          waiting && <p className={css.say}>{waiting}</p>
        )}
        <input
          id="login-email"
          type="email"
          aria-label="Email"
          placeholder="Email"
          value={email}
          onChange={(e) => { setEmail(e.target.value); setError(""); }}
          required
          autoComplete="email"
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? "login-error" : undefined}
          className={`${css.field} ${css.email}`}
        />
        <input
          id="login-password"
          type={showPassword ? "text" : "password"}
          aria-label="Password"
          placeholder="Password"
          value={password}
          onChange={(e) => { setPassword(e.target.value); setError(""); }}
          required
          autoComplete="current-password"
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? "login-error" : undefined}
          className={`${css.field} ${css.password}`}
        />
        <button type="button" onClick={() => setShowPassword((v) => !v)} aria-label={showPassword ? "Hide password" : "Show password"} className={css.eye}>
          <Brass name={showPassword ? "eyeoff" : "eye"} size={24} />
        </button>
        <button type="submit" disabled={loading} data-busy={loading || undefined} className={css.open}>
          <span>{loading ? "Opening…" : vote ? "Log in and vote" : "Log in"}</span>
        </button>
        <Link href="/forgot-password" className={`${css.side} left-[5%]`}>Forgot password</Link>
        <Link href={signup} className={`${css.side} right-[5%]`}>New here?</Link>
      </form>
      <div className="px-7">
        <PasteLink />
        <Link href="/join" className={`${WORDS} w-full justify-center`}>Got a group&apos;s code? Join it here</Link>
      </div>
    </DoorRoom>
  );
}
