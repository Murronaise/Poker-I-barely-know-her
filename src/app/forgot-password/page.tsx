"use client";

import { useState } from "react";
import Link from "@/lib/groups/nav";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";
import { Mail } from "@/components/icons";
import {
  ClubDoor,
  doorInputClass,
  doorLabelClass,
  doorPrimaryClass,
} from "@/app/(auth)/_components/ClubDoor";
import { validateEmail } from "@/lib/validation";
import { plainError } from "@/lib/plain-error";

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [sent, setSent] = useState(false);
  const supabase = createSupabaseBrowserClient();

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");

    const emailError = validateEmail(email);
    if (emailError) {
      setError(emailError);
      return;
    }

    setLoading(true);
    try {
      const redirectTo = `${window.location.origin}/reset-password`;
      const { error: resetError } = await supabase.auth.resetPasswordForEmail(
        email.trim(),
        { redirectTo },
      );

      if (resetError) {
        setError(plainError(resetError, "That didn't send. Try again in a minute."));
        setLoading(false);
        return;
      }

      setSent(true);
      setLoading(false);
    } catch (err) {
      setError(plainError(err, "That didn't send. Try again in a minute."));
      setLoading(false);
    }
  };

  return (
    <ClubDoor
      backHref="/login"
      backLabel="Back to log in"
      plaque={sent ? "Spare key on its way" : "Lost your key?"}
      title={sent ? "Check your email" : "Reset your password"}
      subtitle={sent ? "We sent you a reset link" : "We'll email you a link to set a new one"}
      emblem={sent ? "mail" : "key"}
      tone={sent ? "green" : "amber"}
      slot={sent ? "Check the letterbox" : "Knock knock"}
    >
      {sent ? (
        <div className="space-y-4 text-center">
          <p className="text-white/70 text-sm leading-relaxed">
            If an account exists for <span className="font-bold text-white break-all">{email}</span>, we&apos;ve sent a password reset link. Check your inbox.
          </p>
          <Link href="/login" className={`${doorPrimaryClass} !mt-5`}>
            Back to log in
          </Link>
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="space-y-4" noValidate>
          <p className="text-sm text-white/60 leading-relaxed">
            Happens to the best of us. We&apos;ll post a fresh key to your inbox so you can cut a new password.
          </p>
          <div>
            <label htmlFor="forgot-password-email" className={doorLabelClass}>
              Email
            </label>
            <input
              id="forgot-password-email"
              type="email"
              value={email}
              onChange={(e) => { setEmail(e.target.value); setError(""); }}
              required
              autoComplete="email"
              className={doorInputClass}
              placeholder="you@example.com"
            />
          </div>

          {error && (
            <div role="alert" aria-live="polite" className="bg-red-400/10 border border-red-400/30 rounded-xl px-4 py-3">
              <p className="text-sm font-semibold text-red-400">{error}</p>
            </div>
          )}

          <button type="submit" disabled={loading} className={`${doorPrimaryClass} !mt-6`}>
            <Mail size={16} aria-hidden="true" />
            {loading ? "Sending..." : "Send reset link"}
          </button>
        </form>
      )}
    </ClubDoor>
  );
}
