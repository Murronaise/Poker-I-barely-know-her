"use client";

// "Turn on notifications" card for the Account page. Subscribes this browser
// (or home-screen install) to web push and stores the subscription in
// Supabase via the register_web_push RPC. The server then includes it in
// every reminder (src/lib/push.ts → src/lib/web-push.ts).
//
// iPhone rule: web push only exists once the site has been added to the Home
// Screen (iOS 16.4+), and the permission prompt must come from a tap, so
// the subscribe call runs straight from the button's click handler.
//
// Below that, per-type switches (RSVP reminders, game confirmed, game day,
// results, money owed) stored in public.notification_preferences. They apply
// to every device of the account, phone app included; all on by default.

import { askSite } from "@/lib/groups/ask-site";
import { useEffect, useRef, useState } from "react";
import Link from "@/lib/groups/nav";
import { GO, PLAIN } from "@/components/vault/kit";
import Switch from "@/components/vault/Switch";
import { Brass, Bell, BellOff, ChevronDown, Send, Smartphone } from "@/components/icons";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";
import { subscribeToPush, unregisterThisBrowser } from "@/lib/web-push-client";
import { usePushStatus } from "@/lib/use-push-status";
import {
  DEFAULT_NOTIFICATION_PREFS,
  NOTIFICATION_TYPES,
  type NotificationPrefColumn,
  type NotificationPrefs,
} from "@/lib/notification-types";
import { plainError } from "@/lib/plain-error";

type PrefsState =
  | { status: "loading" }
  | { status: "signed-out" }
  | { status: "unavailable" }
  | { status: "ready"; userId: string; prefs: NotificationPrefs };

function NotificationTypeSwitches() {
  const supabase = createSupabaseBrowserClient();
  const [state, setState] = useState<PrefsState>({ status: "loading" });
  const [saving, setSaving] = useState<NotificationPrefColumn | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const { data: auth } = await supabase.auth.getUser();
      const user = auth.user;
      if (cancelled) return;
      if (!user) {
        setState({ status: "signed-out" });
        return;
      }
      const { data, error: loadErr } = await supabase
        .from("notification_preferences")
        .select("rsvp_reminders, game_confirmed, results, money_owed, game_day")
        .eq("user_id", user.id)
        .maybeSingle();
      if (cancelled) return;
      if (loadErr) {
        setState({ status: "unavailable" });
        return;
      }
      setState({
        status: "ready",
        userId: user.id,
        prefs: { ...DEFAULT_NOTIFICATION_PREFS, ...((data ?? {}) as Partial<NotificationPrefs>) },
      });
    })();
    return () => {
      cancelled = true;
    };
  }, [supabase]);

  if (state.status === "signed-out" || state.status === "unavailable") return null;

  const toggle = async (column: NotificationPrefColumn) => {
    if (state.status !== "ready" || saving) return;
    const previous = state.prefs;
    const next = { ...previous, [column]: !previous[column] };
    setState({ ...state, prefs: next });
    setSaving(column);
    setError(null);
    const { error: saveErr } = await supabase
      .from("notification_preferences")
      .upsert({ user_id: state.userId, ...next }, { onConflict: "user_id" });
    if (saveErr) {
      setState({ ...state, prefs: previous });
      setError(plainError(saveErr, "Couldn't save that. Try again."));
    }
    setSaving(null);
  };

  return (
    <div className="pt-4">
      <h3 className="text-[17px] font-bold">Alerts you get</h3>
      <p className="text-[15px] text-[#C9C4B8]">The same on all your phones.</p>
      {state.status === "loading" ? (
        <div className="h-40 rounded-lg bg-white/5 animate-pulse" />
      ) : (
        <ul>
          {NOTIFICATION_TYPES.map(({ column, label, description }) => (
            <li key={column}>
              <Switch on={state.prefs[column]} title={label} detail={description} disabled={saving !== null} onToggle={() => void toggle(column)} />
            </li>
          ))}
        </ul>
      )}
      {error && (
        <p role="alert" className="mt-3 text-[15px] font-semibold text-[#FF6F61]">
          {error}
        </p>
      )}
    </div>
  );
}

export default function NotificationSettings() {
  const supabase = createSupabaseBrowserClient();
  const { status, resaveFailed, refresh, setStatus } = usePushStatus();
  const [busy, setBusy] = useState<"on" | "off" | "test" | null>(null);
  const [message, setMessage] = useState<{ kind: "ok" | "error"; text: string } | null>(null);

  // Links straight here (#notifications) arrive before it's drawn.
  const landed = useRef(false);
  useEffect(() => {
    if (landed.current || status === "checking" || window.location.hash !== "#notifications") return;
    landed.current = true;
    document.getElementById("notifications")?.scrollIntoView();
  }, [status]);

  // The browser holds a subscription the server failed to re-save on the
  // last status check — derived, not stored, so it clears itself the moment
  // a later refresh succeeds, same as before the shared-hook refactor.
  const shownMessage =
    message ??
    (resaveFailed
      ? {
          kind: "error" as const,
          text: "That didn't go through. Tap Turn on to try again.",
        }
      : null);

  const turnOn = async () => {
    setBusy("on");
    setMessage(null);
    try {
      const result = await subscribeToPush(supabase);
      setStatus(result);
      if (result === "on") {
        setMessage({ kind: "ok", text: "Notifications are on." });
      }
    } catch (err) {
      setMessage({
        kind: "error",
        text: plainError(err, "Couldn't turn on notifications. Try again in a minute."),
      });
      // The browser may hold a subscription the server never saved, so do
      // not let a status re-check report "On" here.
      setStatus("off");
    } finally {
      setBusy(null);
    }
  };

  const turnOff = async () => {
    setBusy("off");
    setMessage(null);
    await unregisterThisBrowser();
    await refresh();
    setBusy(null);
  };

  const sendTest = async () => {
    setBusy("test");
    setMessage(null);
    try {
      const { data } = await supabase.auth.getSession();
      const token = data.session?.access_token;
      if (!token) throw new Error("Please log in again.");
      const res = await askSite("/api/push/test", {
        method: "POST",
        headers: { Authorization: `Bearer ${token}` },
      });
      const body = (await res.json().catch(() => ({}))) as { error?: string; sent?: number };
      if (!res.ok) throw new Error(body.error ?? "");
      setMessage({
        kind: "ok",
        text: `Sent to ${body.sent} phone${body.sent === 1 ? "" : "s"}. It should pop up in a few seconds.`,
      });
    } catch (err) {
      setMessage({ kind: "error", text: plainError(err, "The test didn't send. Try again in a minute.") });
    } finally {
      setBusy(null);
    }
  };

  return (
    <section id="notifications" aria-labelledby="alerts-heading" className="scroll-mt-20 pt-9">
      <div className="flex items-center gap-3">
        <Brass name="bell" size={27} />
        <h2 id="alerts-heading" className="flex-1 text-[19px] font-bold leading-tight">Alerts</h2>
        {status === "on" && <span className="text-[15px] font-semibold text-[#7DFF62]">On</span>}
      </div>
      <p className="mb-4 mt-2 text-[15px] leading-snug text-[#C9C4B8]">
        Game-weekend reminders, game confirmations and results. On Android you can answer &quot;I&apos;m in&quot; or
        &quot;I&apos;m out&quot; straight from the alert. Nothing during a game.
      </p>

      {status === "checking" && <div className="h-12 rounded-lg bg-white/5 animate-pulse" />}

      {status === "needs-install" && (
        <div className="flex flex-col gap-4">
          <div className="flex items-start gap-3">
            <Smartphone size={18} className="text-[#7DFF62] shrink-0 mt-0.5" />
            <p className="text-[15px] leading-snug text-[#C9C4B8]">
              On iPhone, notifications only work once Poker Tracker is on your Home Screen. In Safari open the
              menu beside the address bar, tap <span className="font-bold text-white">Share</span>, then
              <span className="font-bold text-white"> View More</span> and
              <span className="font-bold text-white"> Add to Home Screen</span>. Open it from there and come
              back to this page.
            </p>
          </div>
          <Link href="/install" className={`${GO} w-full`}>
            Show me how
          </Link>
        </div>
      )}

      {status === "unsupported" && (
        <p className="text-[15px] leading-snug text-[#C9C4B8]">
          This browser can&apos;t do notifications. Try Chrome on Android, or Safari on iPhone after adding the site to
          your Home Screen.
        </p>
      )}

      {status === "denied" && (
        <div className="flex items-start gap-3">
          <BellOff size={18} className="text-red-400 shrink-0 mt-0.5" />
          <p className="text-[15px] leading-snug text-[#C9C4B8]">
            Notifications are blocked for this site. Turn them on in your phone&apos;s settings (iPhone: Settings →
            Notifications → Poker Tracker; Android: long-press the app icon → App info → Notifications), then reload
            this page.
          </p>
        </div>
      )}

      {status === "off" && (
        <button type="button" onClick={turnOn} disabled={busy !== null} className={`${GO} w-full`}>
          <Bell size={16} />
          {busy === "on" ? "Turning on..." : "Turn on notifications"}
        </button>
      )}

      {status === "on" && (
        <div className="flex gap-3">
          <button type="button" onClick={sendTest} disabled={busy !== null} className={`${GO} flex-1`}>
            <Send size={16} />
            {busy === "test" ? "Sending..." : "Send me a test"}
          </button>
          <button type="button" onClick={turnOff} disabled={busy !== null} className={`${PLAIN} flex-1`}>
            <BellOff size={16} />
            {busy === "off" ? "Turning off..." : "Turn off"}
          </button>
        </div>
      )}

      {shownMessage && (
        <p role={shownMessage.kind === "error" ? "alert" : "status"} className={`mt-4 text-[15px] font-semibold ${shownMessage.kind === "error" ? "text-[#FF6F61]" : "text-[#7DFF62]"}`}>
          {shownMessage.text}
        </p>
      )}

      {status === "on" && <NotificationTypeSwitches />}
      {status !== "on" && status !== "checking" && (
        <details className="group mt-3">
          <summary className="flex min-h-11 cursor-pointer list-none items-center gap-2 text-[15px] font-semibold text-[#7DFF62] hover:text-white [&::-webkit-details-marker]:hidden">
            Choose which alerts you get
            <ChevronDown size={16} aria-hidden="true" className="text-white/55 transition-transform group-open:rotate-180" />
          </summary>
          <NotificationTypeSwitches />
        </details>
      )}
    </section>
  );
}
