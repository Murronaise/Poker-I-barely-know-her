"use client";

import { useState, useEffect } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";
import { CheckCircle, KeyRound } from "lucide-react";
import {
  ClubDoor,
  doorInputClass,
  doorLabelClass,
  doorPrimaryClass,
  type DoorEmblem,
  type DoorTone,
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

  // Medallion + slot copy follow the exact same gate order as the body below
  // (reject first, then done, then still-checking, then the form).
  const door: { emblem: DoorEmblem; tone: DoorTone; plaque: string; slot: string } =
    tokenValid === false
      ? { emblem: "void", tone: "red", plaque: "Key not recognised", slot: "Door stays shut" }
      : done
        ? { emblem: "open", tone: "green", plaque: "New key cut", slot: "Door's open" }
        : tokenValid === null
          ? { emblem: "checking", tone: "amber", plaque: "Checking your key", slot: "One moment" }
          : { emblem: "key", tone: "green", plaque: "Key cutting", slot: "Cut a new key" };

  return (
    <ClubDoor
      backHref="/login"
      backLabel="Back to log in"
      plaque={door.plaque}
      title="New password"
      subtitle="Choose a strong new password"
      emblem={door.emblem}
      tone={door.tone}
      slot={door.slot}
    >
      {tokenValid === false ? (
        <div className="space-y-4 text-center">
          <p className="text-white/70 text-sm leading-relaxed">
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
          <div className="inline-flex items-center gap-2 text-[#39FF14]">
            <CheckCircle size={18} aria-hidden="true" />
            <span className="text-sm font-black">All set</span>
          </div>
          <p className="text-white/70 text-sm">
            Password updated. Redirecting to login…
          </p>
        </div>
      ) : tokenValid === null ? (
        <div className="text-center text-white/60 text-sm py-6">Validating link…</div>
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
              placeholder="At least 8 chars, with a number"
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
            <div role="alert" aria-live="polite" className="bg-red-400/10 border border-red-400/30 rounded-xl px-4 py-3">
              <p className="text-sm font-semibold text-red-400">{error}</p>
            </div>
          )}

          <button type="submit" disabled={loading} className={`${doorPrimaryClass} !mt-6`}>
            <KeyRound size={16} className="transition-transform group-hover:rotate-45" aria-hidden="true" />
            {loading ? "Updating..." : "Update Password"}
          </button>
        </form>
      )}
    </ClubDoor>
  );
}
