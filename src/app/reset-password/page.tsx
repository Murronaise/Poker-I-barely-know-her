"use client";

import { useState, useEffect } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";
import { ChevronLeft, CheckCircle } from "lucide-react";
import { validatePassword } from "@/lib/validation";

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
        setError(updateError.message || "Could not update password.");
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
      setError(err instanceof Error ? err.message : "Something went wrong.");
      setLoading(false);
    }
  };

  return (
    <main className="flex-1 flex flex-col items-center justify-center bg-[radial-gradient(circle_at_top,_rgba(57,255,20,0.05)_0%,_rgba(14,17,23,1)_60%)] text-[#FAFAFA] px-4 py-5">
      <Link
        href="/login"
        className="absolute top-6 left-4 inline-flex items-center gap-2 text-base text-white/50 hover:text-[#39FF14] font-semibold transition-colors"
      >
        <ChevronLeft size={18} />
        <span>Back to Login</span>
      </Link>

      <div className="w-full max-w-sm">
        <div className="mb-8 text-center">
          <h1 className="text-3xl md:text-4xl font-black tracking-tight uppercase leading-none mb-2">
            New Password
          </h1>
          <p className="text-white/50 text-base">Choose a strong new password</p>
        </div>

        <div className="bg-white/5 backdrop-blur-xl border border-white/10 rounded-2xl p-6 md:p-8">
          {tokenValid === false ? (
            <div className="space-y-4 text-center">
              <p className="text-white/70 text-sm">
                You can only set a new password from the link in a password-reset
                email, and this page wasn&apos;t opened from one (or the link has
                expired or was already used). Request a new link to continue.
              </p>
              <Link
                href="/forgot-password"
                className="block w-full text-center bg-[#39FF14]/20 hover:bg-[#39FF14]/30 border border-[#39FF14]/50 text-[#39FF14] font-black uppercase text-sm py-3 rounded-lg transition-colors mt-4"
              >
                Request New Link
              </Link>
            </div>
          ) : done ? (
            <div className="space-y-4 text-center">
              <div className="mx-auto w-14 h-14 rounded-full bg-[#39FF14]/10 border border-[#39FF14]/30 flex items-center justify-center">
                <CheckCircle className="text-[#39FF14]" size={28} />
              </div>
              <p className="text-white/70 text-sm">
                Password updated. Redirecting to login…
              </p>
            </div>
          ) : tokenValid === null ? (
            <div className="text-center text-white/50 text-sm py-6">Validating link…</div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-4" noValidate>
              <div>
                <label htmlFor="reset-password-new" className="block text-xs font-bold text-white/50 uppercase mb-2 tracking-widest">
                  New Password
                </label>
                <input
                  id="reset-password-new"
                  type="password"
                  value={password}
                  onChange={(e) => { setPassword(e.target.value); setError(""); }}
                  required
                  autoComplete="new-password"
                  className="w-full bg-black/40 border border-white/10 rounded-lg px-4 py-3 text-white placeholder-white/30 focus:outline-none focus:border-[#39FF14] focus:ring-1 focus:ring-[#39FF14]/50 transition-colors"
                  placeholder="At least 8 chars, with a number"
                />
              </div>

              <div>
                <label htmlFor="reset-password-confirm" className="block text-xs font-bold text-white/50 uppercase mb-2 tracking-widest">
                  Confirm Password
                </label>
                <input
                  id="reset-password-confirm"
                  type="password"
                  value={confirmPassword}
                  onChange={(e) => { setConfirmPassword(e.target.value); setError(""); }}
                  required
                  autoComplete="new-password"
                  className="w-full bg-black/40 border border-white/10 rounded-lg px-4 py-3 text-white placeholder-white/30 focus:outline-none focus:border-[#39FF14] focus:ring-1 focus:ring-[#39FF14]/50 transition-colors"
                  placeholder="Type it again"
                />
              </div>

              {error && (
                <div role="alert" aria-live="polite" className="bg-red-400/10 border border-red-400/30 rounded-lg px-4 py-3">
                  <p className="text-sm font-semibold text-red-400">{error}</p>
                </div>
              )}

              <button
                type="submit"
                disabled={loading}
                className="w-full bg-[#39FF14]/20 hover:bg-[#39FF14]/30 border border-[#39FF14]/50 text-[#39FF14] font-black uppercase text-sm py-3 rounded-lg transition-colors disabled:opacity-50 disabled:cursor-not-allowed mt-6"
              >
                {loading ? "Updating..." : "Update Password"}
              </button>
            </form>
          )}
        </div>
      </div>
    </main>
  );
}
