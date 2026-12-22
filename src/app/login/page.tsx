"use client";

import { safeNext } from "@/lib/safe-next";
import { useState, useEffect } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";
import { CheckCircle, Eye, EyeOff, KeyRound } from "lucide-react";
import {
  ClubDoor,
  DoorLoading,
  DoorFooterLink,
  doorInputClass,
  doorLabelClass,
  doorPrimaryClass,
  doorRevealButtonClass,
} from "@/app/(auth)/_components/ClubDoor";
import PasteLink from "@/components/invite/PasteLink";
import { loginMessageFor } from "@/lib/login-messages";
import { markFreshLogin } from "@/components/PollLoginPrompt";
import {
  describeSignedOutVote,
  signedOutVoteFor,
  signedOutVotePath,
  type SignedOutVote,
} from "@/lib/signed-out-vote";

// Map Supabase's terse error strings into something the user can act on.
// Anything we don't recognise falls back to the original message.
function friendlyAuthError(message: string): string {
  const lower = message.toLowerCase();
  if (lower.includes("invalid login credentials")) {
    return "Email or password doesn't match our records.";
  }
  if (lower.includes("email not confirmed")) {
    return "Please confirm your email first — check your inbox for the link.";
  }
  if (lower.includes("rate limit")) {
    return "Too many attempts. Please wait a minute and try again.";
  }
  return message;
}

function nextTarget(raw: string | null): string {
  return safeNext(raw, window.location.origin);
}

export default function LoginPage() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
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
        setError(friendlyAuthError(authError.message || "That didn't work. Please try again."));
        setLoading(false);
        return;
      }

      if (!data.session) {
        setError("No session returned. Please try again.");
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
      fetch("/api/signup/check-existing-player", { method: "POST" }).catch(() => {});

      // `replace` (not `push`) so the login page isn't in history, and skip
      // the manual `refresh()` — the Supabase auth listener already triggers
      // a re-render of server-component data on cookie change, and the
      // extra refresh occasionally double-renders the dashboard.
      router.replace(nextTarget(next));
    } catch (err) {
      const errorMsg = err instanceof Error ? err.message : "An error occurred. Please try again.";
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
      plaque="Members' entrance"
      title="Let yourself in"
      subtitle={vote ? `Log in to save your ${describeSignedOutVote(vote)}` : "Log in to vote and track your sessions"}
      emblem="keyhole"
      slot="Members only"
      footer={
        <DoorFooterLink
          prompt="Don't have an account?"
          href={next ? `/signup?next=${encodeURIComponent(next)}` : "/signup"}
          cta="Sign up"
        />
      }
    >
      {success && (
        <div className="bg-[#39FF14]/10 border border-[#39FF14]/30 rounded-xl px-4 py-3 mb-4 flex items-start gap-3">
          <CheckCircle size={18} className="text-[#39FF14] mt-0.5 shrink-0" />
          <p className="text-sm font-semibold text-[#39FF14]">{success}</p>
        </div>
      )}

      <form onSubmit={handleLogin} className="space-y-4" noValidate>
        <div>
          <label htmlFor="login-email" className={doorLabelClass}>
            Email
          </label>
          <input
            id="login-email"
            type="email"
            value={email}
            onChange={(e) => { setEmail(e.target.value); setError(""); }}
            required
            autoComplete="email"
            aria-invalid={error ? true : undefined}
            aria-describedby={error ? "login-error" : undefined}
            className={doorInputClass}
            placeholder="you@example.com"
          />
        </div>

        <div>
          <div className="flex items-center justify-between mb-2">
            <label htmlFor="login-password" className={`${doorLabelClass} !mb-0`}>
              Password
            </label>
            <Link
              href="/forgot-password"
              className="text-xs font-semibold text-[#39FF14]/80 hover:text-[#39FF14] transition-colors"
            >
              Forgot password?
            </Link>
          </div>
          <div className="relative">
            <input
              id="login-password"
              type={showPassword ? "text" : "password"}
              value={password}
              onChange={(e) => { setPassword(e.target.value); setError(""); }}
              required
              autoComplete="current-password"
              aria-invalid={error ? true : undefined}
              aria-describedby={error ? "login-error" : undefined}
              className={`${doorInputClass} pr-12`}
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
        </div>

        {error && (
          <div id="login-error" role="alert" aria-live="polite" className="bg-red-400/10 border border-red-400/30 rounded-xl px-4 py-3">
            <p className="text-sm font-semibold text-red-400">{error}</p>
          </div>
        )}

        <button type="submit" disabled={loading} className={`${doorPrimaryClass} !mt-6`}>
          <KeyRound size={16} className="transition-transform group-hover:rotate-45" aria-hidden="true" />
          {loading ? "Logging in..." : vote ? "Log in and vote" : "Log in"}
        </button>
      </form>
      <PasteLink />
    </ClubDoor>
  );
}
