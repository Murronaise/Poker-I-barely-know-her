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

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { motion } from "framer-motion";
import { Bell, BellOff, BellRing, Send, Smartphone } from "lucide-react";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";
import { VAPID_PUBLIC_KEY } from "@/lib/web-push-config";
import { ensureWebPushRegistered } from "@/lib/web-push-client";
import {
  DEFAULT_NOTIFICATION_PREFS,
  NOTIFICATION_TYPES,
  type NotificationPrefColumn,
  type NotificationPrefs,
} from "@/lib/notification-types";

type Status =
  | "checking"
  | "needs-install" // iPhone/iPad in a browser tab: must add to Home Screen first
  | "unsupported"
  | "denied"
  | "off"
  | "on";

function urlBase64ToUint8Array(base64: string): Uint8Array<ArrayBuffer> {
  const padding = "=".repeat((4 - (base64.length % 4)) % 4);
  const raw = window.atob((base64 + padding).replace(/-/g, "+").replace(/_/g, "/"));
  const out = new Uint8Array(new ArrayBuffer(raw.length));
  for (let i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i);
  return out;
}

function isIOS(): boolean {
  const ua = navigator.userAgent;
  return /iPad|iPhone|iPod/.test(ua) || (ua.includes("Macintosh") && navigator.maxTouchPoints > 1);
}

function isStandalone(): boolean {
  return (
    window.matchMedia("(display-mode: standalone)").matches ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true
  );
}

function pushSupported(): boolean {
  return "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;
}

async function getRegistration(): Promise<ServiceWorkerRegistration> {
  const existing = await navigator.serviceWorker.getRegistration("/");
  if (existing) return existing;
  return navigator.serviceWorker.register("/sw.js", { scope: "/", updateViaCache: "none" });
}

/**
 * Remove this browser's subscription for the signed-in user. Call before
 * signing out so the next person on this device doesn't get our reminders.
 * Best effort: never throws.
 */
export async function unregisterThisBrowser(): Promise<void> {
  try {
    if (!pushSupported()) return;
    const reg = await navigator.serviceWorker.getRegistration("/");
    const sub = await reg?.pushManager.getSubscription();
    if (!sub) return;
    await createSupabaseBrowserClient().rpc("unregister_web_push", { p_endpoint: sub.endpoint });
    await sub.unsubscribe();
  } catch {
    // ignore
  }
}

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
      setError(`Couldn't save: ${saveErr.message}`);
    }
    setSaving(null);
  };

  return (
    <div className="mt-6 pt-5 border-t border-white/10">
      <h3 className="text-xs font-black uppercase tracking-widest text-white/50 mb-1">What to notify me about</h3>
      <p className="text-xs text-white/40 mb-4">Applies to all your devices.</p>
      {state.status === "loading" ? (
        <div className="h-40 rounded-lg bg-white/5 animate-pulse" />
      ) : (
        <ul className="flex flex-col gap-2">
          {NOTIFICATION_TYPES.map(({ column, label, description }, i) => {
            const on = state.prefs[column];
            return (
              <motion.li
                key={column}
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.25, delay: i * 0.04 }}
              >
                <button
                  type="button"
                  role="switch"
                  aria-checked={on}
                  onClick={() => void toggle(column)}
                  disabled={saving !== null}
                  className="w-full flex items-center justify-between gap-4 text-left bg-black/40 hover:bg-black/60 border border-white/10 hover:border-[#39FF14]/30 rounded-lg px-4 py-3 transition-colors disabled:cursor-wait"
                >
                  <span className="min-w-0">
                    <span className="block text-sm font-bold text-white">{label}</span>
                    <span className="block text-xs text-white/40">{description}</span>
                  </span>
                  <span
                    aria-hidden
                    className={`relative shrink-0 w-11 h-6 rounded-full border transition-colors ${
                      on
                        ? "bg-[#39FF14]/30 border-[#39FF14]/60 shadow-[0_0_12px_rgba(57,255,20,0.35)]"
                        : "bg-white/5 border-white/15"
                    }`}
                  >
                    <motion.span
                      layout
                      transition={{ type: "spring", stiffness: 500, damping: 32 }}
                      className={`absolute top-0.5 size-[18px] rounded-full ${
                        on ? "right-0.5 bg-[#39FF14]" : "left-0.5 bg-white/40"
                      }`}
                    />
                  </span>
                </button>
              </motion.li>
            );
          })}
        </ul>
      )}
      {error && (
        <p role="alert" className="text-sm font-semibold text-red-400 mt-3">
          {error}
        </p>
      )}
    </div>
  );
}

export default function NotificationSettings() {
  const supabase = createSupabaseBrowserClient();
  const [status, setStatus] = useState<Status>("checking");
  const [busy, setBusy] = useState<"on" | "off" | "test" | null>(null);
  const [message, setMessage] = useState<{ kind: "ok" | "error"; text: string } | null>(null);

  const refresh = useCallback(async () => {
    if (!pushSupported()) {
      setStatus(isIOS() && !isStandalone() ? "needs-install" : "unsupported");
      return;
    }
    if (Notification.permission === "denied") {
      setStatus("denied");
      return;
    }
    try {
      const reg = await getRegistration();
      const sub = await reg.pushManager.getSubscription();
      if (!sub || Notification.permission !== "granted") {
        setStatus("off");
        return;
      }
      // The browser holds a subscription, but the server may not know about
      // it (a save that half-failed, or a rotated address). Re-save it, and
      // only show "On" once the server has it.
      const saved = await ensureWebPushRegistered(supabase);
      if (saved.status === "registered") {
        setStatus("on");
      } else {
        setStatus("off");
        setMessage({
          kind: "error",
          text: "Couldn't confirm this device with the server. Tap Turn on to try again.",
        });
      }
    } catch {
      setStatus("off");
    }
  }, [supabase]);

  useEffect(() => {
    // Browser-only checks; deferred so it never runs during SSR/hydration.
    const id = window.setTimeout(() => void refresh(), 0);
    return () => window.clearTimeout(id);
  }, [refresh]);

  const turnOn = async () => {
    setBusy("on");
    setMessage(null);
    try {
      // Must be the first await after the tap on iOS.
      const permission = await Notification.requestPermission();
      if (permission !== "granted") {
        setStatus(permission === "denied" ? "denied" : "off");
        return;
      }
      const reg = await getRegistration();
      await navigator.serviceWorker.ready;
      const sub =
        (await reg.pushManager.getSubscription()) ??
        (await reg.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: urlBase64ToUint8Array(VAPID_PUBLIC_KEY),
        }));
      const json = sub.toJSON();
      const { error } = await supabase.rpc("register_web_push", {
        p_endpoint: sub.endpoint,
        p_p256dh: json.keys?.p256dh ?? "",
        p_auth: json.keys?.auth ?? "",
        p_user_agent: navigator.userAgent,
      });
      if (error) throw new Error(error.message);
      setStatus("on");
      setMessage({ kind: "ok", text: "Notifications are on for this device." });
    } catch (err) {
      setMessage({
        kind: "error",
        text: err instanceof Error ? `Couldn't turn on notifications: ${err.message}` : "Couldn't turn on notifications.",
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
      const res = await fetch("/api/push/test", {
        method: "POST",
        headers: { Authorization: `Bearer ${token}` },
      });
      const body = (await res.json().catch(() => ({}))) as { error?: string; sent?: number };
      if (!res.ok) throw new Error(body.error ?? `Server returned ${res.status}`);
      setMessage({
        kind: "ok",
        text: `Sent to ${body.sent} device${body.sent === 1 ? "" : "s"}. It should pop up in a few seconds.`,
      });
    } catch (err) {
      setMessage({ kind: "error", text: err instanceof Error ? err.message : "Test failed." });
    } finally {
      setBusy(null);
    }
  };

  const btn =
    "bg-[#39FF14]/20 hover:bg-[#39FF14]/30 border border-[#39FF14]/50 text-[#39FF14] font-black uppercase text-sm py-3 px-6 rounded-lg transition-colors disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2";
  const ghostBtn =
    "bg-white/5 hover:bg-white/10 border border-white/10 text-white/80 font-black uppercase text-sm py-3 px-6 rounded-lg transition-colors disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2";

  return (
    <motion.section
      id="notifications"
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.35 }}
      className="bg-white/5 backdrop-blur-xl border border-white/10 rounded-2xl p-6 mt-6 flex flex-col scroll-mt-24"
    >
      <div className="flex items-center gap-2 mb-1">
        {status === "on" ? (
          <BellRing size={18} className="text-[#39FF14]" />
        ) : (
          <Bell size={18} className="text-[#39FF14]" />
        )}
        <h2 className="text-lg font-black uppercase">Notifications</h2>
        {status === "on" && (
          <span className="ml-2 text-[10px] font-black uppercase tracking-widest text-[#39FF14] bg-[#39FF14]/10 border border-[#39FF14]/30 rounded-full px-2 py-0.5">
            On
          </span>
        )}
      </div>
      <p className="text-xs text-white/40 mb-5">
        Game-weekend reminders, game confirmations and results. On Android you can answer &quot;I&apos;m in&quot; /
        &quot;I&apos;m out&quot; straight from the notification. Nothing during a game.
      </p>

      {status === "checking" && <div className="h-12 rounded-lg bg-white/5 animate-pulse" />}

      {status === "needs-install" && (
        <div className="flex flex-col gap-4">
          <div className="flex items-start gap-3 bg-black/40 border border-white/10 rounded-lg px-4 py-3">
            <Smartphone size={18} className="text-[#39FF14] shrink-0 mt-0.5" />
            <p className="text-sm text-white/70">
              On iPhone, notifications only work once Poker Tracker is on your Home Screen. In Safari open the
              menu beside the address bar, tap <span className="font-bold text-white">Share</span>, then
              <span className="font-bold text-white"> View More</span> and
              <span className="font-bold text-white"> Add to Home Screen</span>. Open it from there and come
              back to this page.
            </p>
          </div>
          <Link href="/install" className={`${btn} sm:self-start`}>
            Show me how
          </Link>
        </div>
      )}

      {status === "unsupported" && (
        <p className="text-sm text-white/60 bg-black/40 border border-white/10 rounded-lg px-4 py-3">
          This browser can&apos;t do notifications. Try Chrome on Android, or Safari on iPhone after adding the site to
          your Home Screen.
        </p>
      )}

      {status === "denied" && (
        <div className="flex items-start gap-3 bg-black/40 border border-white/10 rounded-lg px-4 py-3">
          <BellOff size={18} className="text-red-400 shrink-0 mt-0.5" />
          <p className="text-sm text-white/70">
            Notifications are blocked for this site. Turn them on in your phone&apos;s settings (iPhone: Settings →
            Notifications → Poker Tracker; Android: long-press the app icon → App info → Notifications), then reload
            this page.
          </p>
        </div>
      )}

      {status === "off" && (
        <button type="button" onClick={turnOn} disabled={busy !== null} className={`${btn} sm:self-start`}>
          <Bell size={16} />
          {busy === "on" ? "Turning on..." : "Turn on notifications"}
        </button>
      )}

      {status === "on" && (
        <div className="flex flex-col sm:flex-row gap-3">
          <button type="button" onClick={sendTest} disabled={busy !== null} className={btn}>
            <Send size={16} />
            {busy === "test" ? "Sending..." : "Send me a test"}
          </button>
          <button type="button" onClick={turnOff} disabled={busy !== null} className={ghostBtn}>
            <BellOff size={16} />
            {busy === "off" ? "Turning off..." : "Turn off on this device"}
          </button>
        </div>
      )}

      {message && (
        <div
          role={message.kind === "error" ? "alert" : "status"}
          aria-live="polite"
          className={
            message.kind === "error"
              ? "bg-red-400/10 border border-red-400/30 rounded-lg px-4 py-3 mt-4"
              : "bg-[#39FF14]/10 border border-[#39FF14]/30 rounded-lg px-4 py-3 mt-4"
          }
        >
          <p className={`text-sm font-semibold ${message.kind === "error" ? "text-red-400" : "text-[#39FF14]"}`}>
            {message.text}
          </p>
        </div>
      )}

      {status !== "checking" && <NotificationTypeSwitches />}
    </motion.section>
  );
}
