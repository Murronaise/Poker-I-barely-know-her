"use client";

import { useState, useEffect } from "react";
import Link, { useRouter } from "@/lib/groups/nav";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";
import { CheckCircle } from "@/components/icons";
import {
  ClubDoor,
  doorInputClass,
  doorLabelClass,
  doorErrorClass,
  doorPrimaryClass,
} from "@/app/(auth)/_components/ClubDoor";
import { validatePassword } from "@/lib/validation";
import { plainError } from "@/lib/plain-error";

export default function ResetPasswordPage() {
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [done, setDone] = useState(false);
  const [tokenValid, setTokenValid] = useState<boolean | null>(null);
  const router = useRouter();
  const supabase = createSupabaseBrowserClient();

  // The new-password form is shown ONLY for a genuine recovery session: the
  // visitor arrived through the link in a reset email, which makes Supabase
  // fire a PASSWORD_RECOVERY event. Merely being signed in is not enough,
  // otherwise anyone holding a friend's unlocked phone could open this page
  // and set a new password without knowing the old one.
  //
  // A refresh mid-flow loses the link's code from the URL, so once the event
  // has fired we remember that in this tab only (sessionStorage) and accept
  // the still-open recovery session after a reload.
  useEffect(() => {
    let cancelled = false;
    const FLAG = "pt-password-recovery";

    const { data: subscription } = supabase.auth.onAuthStateChange((event) => {
      if (event === "PASSWORD_RECOVERY") {
        try { sessionStorage.setItem(FLAG, "1"); } catch { /* private mode */ }
        if (!cancelled) setTokenValid(true);
      }
    });

    // Did the visitor arrive from an email link at all? (code for the PKCE
    // flow, hash tokens for the older flow, or an error from an expired link)
    const url = new URL(window.location.href);
    const hash = new URLSearchParams(window.location.hash.replace(/^#/, ""));
    const hasLinkError = url.searchParams.has("error") || hash.has("error");
    const arrivedFromLink =
      url.searchParams.has("code") ||
      url.searchParams.has("token_hash") ||
      hash.get("type") === "recovery";

    let timer: ReturnType<typeof setTimeout> | undefined;
    if (hasLinkError) {
      // Resolve on a microtask rather than synchronously in the effect body
      // (avoids cascading renders; matches the other branches below, which
      // all resolve from a callback).
      queueMicrotask(() => { if (!cancelled) setTokenValid(false); });
    } else if (arrivedFromLink) {
      // Give Supabase time to swap the link's code for a session and fire
      // PASSWORD_RECOVERY; if it never does, the link was bad or used.
      timer = setTimeout(() => {
        if (!cancelled) setTokenValid((v) => (v === null ? false : v));
      }, 10000);
    } else {
      let remembered = false;
      try { remembered = sessionStorage.getItem(FLAG) === "1"; } catch { /* ignore */ }
      if (!remembered) {
        queueMicrotask(() => { if (!cancelled) setTokenValid(false); });
      } else {
        supabase.auth.getSession().then(({ data }) => {
          if (cancelled) return;
          setTokenValid(data.session ? true : false);
        });
      }
    }

    return () => {
      cancelled = true;
      if (timer) clearTimeout(timer);
      subscription.subscription.unsubscribe();
    };
  }, [supabase]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");

    const passwordError = validatePassword(password);
    if (passwordError) {
      setError(passwordError);
      return;
    }
    if (password !== confirmPassword) {
      setError("Passwords don't match.");
      return;
    }

    setLoading(true);
    try {
      const { error: updateError } = await supabase.auth.updateUser({ password });
      if (updateError) {
        setError(plainError(updateError, "Couldn't change your password. Try again in a minute."));
        setLoading(false);
        return;
      }

      // Sign out so they log in fresh with the new password. Await before
      // showing the success state so a slow signOut can't race the redirect
      // (previously the 2s timeout sometimes fired with the old session
      // still active).
      await supabase.auth.signOut();
      try { sessionStorage.removeItem("pt-password-recovery"); } catch { /* ignore */ }
      setDone(true);
      setLoading(false);
      setTimeout(() => router.push("/login?message=password-updated"), 1500);
    } catch (err) {
      setError(plainError(err, "Couldn't change your password. Try again in a minute."));
      setLoading(false);
    }
  };

  // The same order as the body below: reject first, then done, then still checking, then the form.
  const plaque = tokenValid === false ? "Key not recognised" : done ? "New key cut" : tokenValid === null ? "Checking your key" : "Cut a new key";

  return (
    <ClubDoor
      backHref="/login"
      backLabel="Back to log in"
      plaque={plaque}
      title="New password"
      subtitle="Choose a strong new password"
      shut={!done && !tokenValid}
    >
      {tokenValid === false ? (
        <div className="space-y-4 text-center">
          <p className="text-[17px] leading-snug text-[#C9C4B8]">
            You can only set a new password from the link in a password-reset
            email, and this page wasn&apos;t opened from one (or the link has
            expired or was already used). Request a new link to continue.
          </p>
          <Link href="/forgot-password" className={`${doorPrimaryClass} !mt-5`}>
            Ask for a new link
          </Link>
        </div>
      ) : done ? (
        <div className="space-y-2 text-center py-2">
          <p className="inline-flex items-center gap-2 text-[19px] font-bold text-[#7DFF62]">
            <CheckCircle size={22} aria-hidden="true" /> All set
          </p>
          <p className="text-[17px] text-[#C9C4B8]">
            Password updated. Taking you to log in…
          </p>
        </div>
      ) : tokenValid === null ? (
        <div className="py-6 text-center text-[17px] text-[#C9C4B8]">Checking your link…</div>
      ) : (
        <form onSubmit={handleSubmit} className="space-y-4" noValidate>
          <div>
            <label htmlFor="reset-password-new" className={doorLabelClass}>
              New password
            </label>
            <input
              id="reset-password-new"
              type="password"
              value={password}
              onChange={(e) => { setPassword(e.target.value); setError(""); }}
              required
              autoComplete="new-password"
              className={doorInputClass}
              placeholder="8 or more, with a number"
            />
          </div>

          <div>
            <label htmlFor="reset-password-confirm" className={doorLabelClass}>
              Type it again
            </label>
            <input
              id="reset-password-confirm"
              type="password"
              value={confirmPassword}
              onChange={(e) => { setConfirmPassword(e.target.value); setError(""); }}
              required
              autoComplete="new-password"
              className={doorInputClass}
              placeholder="Type it again"
            />
          </div>

          {error && (
            <p role="alert" className={doorErrorClass}>{error}</p>
          )}

          <button type="submit" disabled={loading} className={`${doorPrimaryClass} !mt-6`}>
            {loading ? "Saving..." : "Save new password"}
          </button>
        </form>
      )}
    </ClubDoor>
  );
}
