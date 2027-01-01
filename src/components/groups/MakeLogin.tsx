"use client";

// An email and a password, for somebody who's never been in. It's marked as
// made for a group, so it isn't put in Toby's (20270104_groups_screens.sql).

import { useId, useState, type FormEvent, type ReactNode } from "react";
import { Eye, EyeOff } from "@/components/icons";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";
import { plainError } from "@/lib/plain-error";
import { validateEmail, validatePassword } from "@/lib/validation";
import { BOX, GO, PANEL, QUIET } from "./GroupCard";

export default function MakeLogin({ name, backTo, go, done, above }: {
  name: string;
  /** This page, to come back to from the email or from logging in. */
  backTo: string;
  go: string;
  /** They're logged in. Resolves with what went wrong, if something did. */
  done: () => Promise<string | null>;
  above: ReactNode;
}) {
  const id = useId();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [shown, setShown] = useState(false);
  const [busy, setBusy] = useState(false);
  const [wrong, setWrong] = useState("");
  const [made, setMade] = useState(false);
  const [emailed, setEmailed] = useState(false);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (busy) return;
    const no = made ? null : validateEmail(email) || validatePassword(password);
    if (no) return setWrong(no);
    setBusy(true);
    setWrong("");
    try {
      // Only what comes after can have gone wrong if the login's there already.
      if (!made) {
        const { data, error } = await createSupabaseBrowserClient().auth.signUp({
          email: email.trim(), password,
          options: { emailRedirectTo: `${window.location.origin}${backTo}`, data: { player_name: name, outside: "true" } },
        });
        if (error) return setWrong(/already/i.test(error.message) ? "There's already a login with that email. Use it instead." : plainError(error, "That didn't work. Try again."));
        // An email that's already used gets a made-up answer with nothing behind it.
        if (!data.user || (!data.session && data.user.identities?.length === 0)) return setWrong("There's already a login with that email. Use it instead.");
        if (!data.session) return setEmailed(true);
        setMade(true);
      }
      const problem = await done();
      if (problem) setWrong(problem);
    } catch (err) {
      setWrong(plainError(err, "That didn't work. Try again."));
    } finally {
      setBusy(false);
    }
  };

  if (emailed) {
    return (
      <div className="pt-16 text-center" role="status">
        <h1 className="text-[1.75rem] font-black tracking-tight">Check your email</h1>
        <p className="mt-2 text-base leading-snug text-white/75">We&apos;ve sent a link to {email.trim()}. Tap it and you&apos;ll come straight back here.</p>
      </div>
    );
  }

  return (
    <form onSubmit={submit} noValidate className="flex min-h-full flex-1 flex-col">
      {above}
      <div className={`${PANEL} mt-4`}>
        <label htmlFor={`${id}e`} className="block text-base font-extrabold">Email</label>
        <input id={`${id}e`} type="email" autoComplete="email" inputMode="email" value={email} disabled={made} onChange={(e) => { setEmail(e.target.value); setWrong(""); }} placeholder="you@example.com" className={`${BOX} mt-2`} />
        <label htmlFor={`${id}p`} className="mt-4 block text-base font-extrabold">Password</label>
        <div className="relative mt-2">
          <input id={`${id}p`} type={shown ? "text" : "password"} autoComplete="new-password" value={password} disabled={made} onChange={(e) => { setPassword(e.target.value); setWrong(""); }} aria-describedby={`${id}h`} className={`${BOX} pr-12`} />
          <button type="button" onClick={() => setShown((s) => !s)} aria-label={shown ? "Hide password" : "Show password"} className="absolute inset-y-0 right-0 grid w-12 place-items-center text-white/60 hover:text-white">
            {shown ? <EyeOff size={18} aria-hidden="true" /> : <Eye size={18} aria-hidden="true" />}
          </button>
        </div>
        <p id={`${id}h`} className="mt-2 text-sm text-white/65">8 or more, with a letter and a number.</p>
      </div>
      {wrong && <p role="alert" className="mt-3 text-[15px] font-bold leading-snug text-red-300">{wrong}</p>}
      <div className="mt-6 grid gap-2.5 pb-[calc(1.5rem+env(safe-area-inset-bottom,0px))]">
        <button type="submit" disabled={busy} className={GO}>{busy ? "One moment…" : go}</button>
        <a href={`/login?next=${encodeURIComponent(backTo)}`} className={QUIET}>I&apos;ve got a login already</a>
      </div>
    </form>
  );
}
