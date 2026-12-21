"use client";

// Body of /install. Two big choices, iPhone or Android, and only that phone's
// steps are shown. After hydration the visitor's device pre-selects one (a
// computer gets neither, just the two choices), and a segmented toggle stays
// at the top to switch. iPhone users in Chrome/Edge/Firefox get that browser's
// steps, Chromium shows a one-tap Install button, and people who are already
// in the installed app, inside another app's built-in browser (WhatsApp,
// Instagram…), or on a computer get a banner aimed at them.

import { useState, type ComponentType, type ReactNode } from "react";
import Image from "next/image";
import Link from "next/link";
import { AnimatePresence, motion } from "framer-motion";
import {
  ArrowRight,
  BellRing,
  CircleChevronDown,
  CircleCheck,
  CircleUser,
  Compass,
  Copy,
  Download,
  Globe,
  Menu,
  MonitorSmartphone,
  Pin,
  Share,
  Smartphone,
  SquarePlus,
  TabletSmartphone,
  type LucideProps,
} from "lucide-react";
import { toast } from "sonner";
import {
  copySiteLink,
  iosAppName,
  openInSafari,
  useInstallEnvironment,
  type InstallEnvironment,
} from "@/lib/install-platform";
import {
  AddToHomeVisual,
  ChromeShareVisual,
  HomeIconVisual,
  MenuShareVisual,
  PinActionVisual,
  SafariAppVisual,
  ViewMoreVisual,
} from "./StepVisuals";
import { runInstallPrompt, useCanOneTapInstall } from "@/components/InstallPrompt";
import BackLink from "@/components/BackLink";
import { usePushStatus, type PushStatus } from "@/lib/use-push-status";

type Step = {
  icon: ComponentType<LucideProps>;
  title: string;
  body: ReactNode;
  /** Small drawing of the control to tap (see StepVisuals). */
  visual?: ReactNode;
};

/** Names of on-screen buttons and menu items, styled so they stand out. */
function Ui({ children }: { children: ReactNode }) {
  return <span className="font-semibold text-white/85">{children}</span>;
}

const IPHONE_STEPS: Step[] = [
  {
    icon: Compass,
    title: "Open this page in Safari",
    body: (
      <>
        Safari is the blue compass app. Opened the link from WhatsApp, Instagram or another
        app? Use the <Ui>Open in Safari</Ui> button at the top of this page first.
      </>
    ),
    visual: <SafariAppVisual />,
  },
  // Matches Safari on iOS 26 and 27. iOS 27 moved Share into the menu next to
  // the address bar, and on both versions Add to Home Screen is hidden behind
  // View More: "scroll down to find it" no longer works.
  {
    icon: Menu,
    title: "Open the menu, then tap Share",
    body: (
      <>
        Tap the menu button beside the address bar (three lines <Ui>☰</Ui> on iOS 27, or{" "}
        <Ui>•••</Ui> on iOS 26), then <Ui>Share</Ui>. If the address bar has shrunk, tap it
        first. If the toolbar shows the Share button itself (a square with an up arrow), tap
        that instead. Safari can show this toolbar at the top or the bottom of the screen
        (your choice, under <Ui>Settings → Safari → Tab Bar</Ui>) — either way, the button
        you want sits right next to the address bar itself.
      </>
    ),
    visual: <MenuShareVisual />,
  },
  {
    icon: CircleChevronDown,
    title: "Tap View More",
    body: (
      <>
        The share sheet only shows a few actions at first. Tap <Ui>View More</Ui> (the round
        button with a down arrow) to see the full list.
      </>
    ),
    visual: <ViewMoreVisual />,
  },
  {
    icon: SquarePlus,
    title: "Tap Add to Home Screen, then Add",
    body: (
      <>
        Leave <Ui>Open as Web App</Ui> switched on, then tap <Ui>Add</Ui>. Not in the list? At
        the bottom, tap <Ui>Edit Actions</Ui> and add <Ui>Add to Home Screen</Ui>.
      </>
    ),
    visual: <AddToHomeVisual />,
  },
  {
    icon: Smartphone,
    title: "Open it from your home screen",
    body: <>Look for the green chip icon. It opens full-screen, just like an app.</>,
    visual: <HomeIconVisual />,
  },
];

// Chrome, Edge, Firefox etc. on iPhone (iOS 16.4+) can add to the home
// screen themselves, so they aren't sent off to Safari.
function iphoneBrowserSteps(browser: string): Step[] {
  return [
    {
      icon: Share,
      title: `Tap Share in ${browser}`,
      body: (
        <>
          In Chrome, the <Ui>Share</Ui> button (a square with an up arrow) is at the right of
          the address bar. In Edge or Firefox, open the menu (<Ui>•••</Ui> or <Ui>☰</Ui>) and
          tap <Ui>Share</Ui>.
        </>
      ),
      visual: <ChromeShareVisual />,
    },
    {
      icon: CircleChevronDown,
      title: "Tap View More if you need to",
      body: (
        <>
          If <Ui>Add to Home Screen</Ui> isn&apos;t in the list, tap <Ui>View More</Ui> (the
          round button with a down arrow) or scroll down.
        </>
      ),
      visual: <ViewMoreVisual />,
    },
    {
      icon: SquarePlus,
      title: "Tap Add to Home Screen, then Add",
      body: (
        <>
          Leave <Ui>Open as Web App</Ui> on if you see it, then tap <Ui>Add</Ui>. Not there?
          Your iPhone needs iOS 16.4 or newer, or use Safari instead.
        </>
      ),
      visual: <AddToHomeVisual />,
    },
    {
      icon: Smartphone,
      title: "Open it from your home screen",
      body: <>Look for the green chip icon. It opens full-screen, just like an app.</>,
      visual: <HomeIconVisual />,
    },
  ];
}

const ANDROID_STEPS: Step[] = [
  {
    icon: Globe,
    title: "Open this page in Chrome",
    body: <>Most Android browsers work, but Chrome gives the smoothest install.</>,
  },
  {
    icon: Download,
    title: "Tap Install app",
    body: (
      <>
        Tap the green <Ui>Install app</Ui>{" "}button above if you see one. No button?
        Open Chrome&apos;s <Ui>⋮</Ui> menu and pick <Ui>Add to Home screen</Ui>, then{" "}
        <Ui>Install</Ui>.
      </>
    ),
  },
  {
    icon: Smartphone,
    title: "Open it from your home screen",
    body: <>It&apos;s on your home screen and in your app drawer, with the green chip icon.</>,
  },
];

const NOTIFICATION_FLOW = [
  { icon: CircleUser, label: "Account" },
  { icon: BellRing, label: "Turn on notifications" },
  { icon: CircleCheck, label: "Allow" },
];

type Platform = "iphone" | "android";

const PLATFORMS: { id: Platform; label: string; hint: string; icon: ComponentType<LucideProps> }[] = [
  { id: "iphone", label: "iPhone", hint: "Safari or iPad", icon: Smartphone },
  { id: "android", label: "Android", hint: "Chrome", icon: TabletSmartphone },
];

export default function InstallGuide() {
  const env = useInstallEnvironment();
  // Whether this phone/browser already has notifications switched on, so the
  // page can say so instead of telling people to turn them on again.
  const { status: pushStatus } = usePushStatus();
  const pushOn = pushStatus === "on";
  const [picked, setPicked] = useState<Platform | null>(null);
  // env is only non-null on the client, so this is null on the server and
  // during hydration: nothing is pre-selected until after mount.
  const detected: Platform | null =
    env === "ios-safari" || env === "ios-browser" || env === "ios-in-app"
      ? "iphone"
      : env === "android"
        ? "android"
        : null;
  const platform = picked ?? detected;
  const browser = env === "ios-browser" ? iosAppName() ?? "your browser" : null;
  const iphoneSteps = browser ? iphoneBrowserSteps(browser) : IPHONE_STEPS;

  return (
    <main className="flex-1 md:min-h-0 md:overflow-auto bg-[radial-gradient(circle_at_top,_rgba(57,255,20,0.06)_0%,_rgba(14,17,23,1)_60%)] text-[#FAFAFA] px-4 md:px-6 xl:px-12 py-5 safe-pb">
      <div className="max-w-3xl mx-auto pb-8">
        <BackLink fallbackHref="/" fallbackLabel="Dashboard" className="mb-6" />
        {/* Hero */}
        <motion.header
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.4, ease: "easeOut" }}
          className="flex items-center gap-4 mb-6"
        >
          <motion.div
            initial={{ scale: 0.6, rotate: -90, opacity: 0 }}
            animate={{ scale: 1, rotate: 0, opacity: 1 }}
            transition={{ type: "spring", damping: 14, stiffness: 160, delay: 0.1 }}
            className="shrink-0"
          >
            <Image
              src="/icons/icon-192.png"
              alt="Poker Tracker app icon"
              width={72}
              height={72}
              className="rounded-2xl border border-white/10 shadow-[0_0_30px_rgba(57,255,20,0.35)]"
            />
          </motion.div>
          <div className="min-w-0">
            <p className="text-xs font-black tracking-widest uppercase text-[#39FF14]">
              Install
            </p>
            <h1 className="text-2xl md:text-4xl font-black tracking-tight uppercase leading-none mt-1">
              Get <span className="text-shimmer">the app</span>
            </h1>
            <p className="text-white/60 text-sm md:text-base mt-2 leading-relaxed">
              Put Poker Tracker on your home screen. It opens full-screen like a real app, and
              it&apos;s how you get game-weekend reminders.
            </p>
          </div>
        </motion.header>

        <StatusBanner env={env} pushStatus={pushStatus} />

        {/* Platform choice: big cards until one is picked, then a compact toggle */}
        <PlatformSwitch value={platform} detected={detected} onChange={setPicked} />

        <AnimatePresence mode="wait" initial={false}>
          {platform === "iphone" && (
            <PlatformPanel
              key="iphone"
              eyebrow={browser ?? "Safari"}
              title="iPhone & iPad"
              steps={iphoneSteps}
              thisDevice={detected === "iphone"}
              footer={<PinTip />}
              other={{ label: "Not on an iPhone? Switch to Android", to: "android" }}
              onSwitch={setPicked}
            />
          )}
          {platform === "android" && (
            <PlatformPanel
              key="android"
              eyebrow="Chrome"
              title="Android"
              steps={ANDROID_STEPS}
              thisDevice={detected === "android"}
              action={<OneTapInstall />}
              other={{ label: "Not on Android? Switch to iPhone", to: "iphone" }}
              onSwitch={setPicked}
            />
          )}
        </AnimatePresence>

        {/* Notifications. Held back until the status check finishes so a phone that
            already has them on never flashes the "turn them on" steps. */}
        {pushStatus !== "checking" && (
        <motion.section
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.4, ease: "easeOut", delay: 0.2 }}
          aria-labelledby="install-notifications"
          className="relative mt-4 overflow-hidden rounded-2xl border border-[#39FF14]/30 bg-white/5 backdrop-blur-xl p-5 md:p-6 shadow-[0_0_40px_rgba(57,255,20,0.08)]"
        >
          <div
            aria-hidden="true"
            className="absolute inset-0 bg-gradient-to-br from-[#39FF14]/10 via-transparent to-cyan-400/5 pointer-events-none"
          />
          <div className="relative">
            <div className="flex items-center gap-3 mb-3">
              <div className="p-2.5 rounded-xl border border-[#39FF14]/30 bg-[#39FF14]/10 shrink-0">
                <BellRing className="text-[#39FF14]" size={20} />
              </div>
              <div className="min-w-0">
                <p className="text-xs font-black tracking-widest uppercase text-[#39FF14]">
                  {pushOn ? "All set" : "Then"}
                </p>
                <h2
                  id="install-notifications"
                  className="text-lg md:text-xl font-black tracking-tight uppercase leading-tight"
                >
                  {pushOn ? "Notifications are on" : "Turn on notifications"}
                </h2>
              </div>
            </div>

            {pushOn ? (
              <>
                <p className="text-sm md:text-base text-white/60 leading-relaxed">
                  This phone will get a nudge when a game weekend is coming up. You can switch
                  them off any time from your <Ui>Account</Ui> page.
                </p>
                <div className="mt-5">
                  <Link
                    href="/account"
                    className="inline-flex items-center justify-center gap-1.5 px-5 py-3 rounded-lg bg-[#39FF14]/20 hover:bg-[#39FF14]/30 border border-[#39FF14]/50 text-[#39FF14] font-black uppercase text-xs tracking-widest transition-all hover:shadow-[0_0_20px_rgba(57,255,20,0.4)]"
                  >
                    Notification settings
                    <ArrowRight size={14} />
                  </Link>
                </div>
              </>
            ) : (
            <>
            <p className="text-sm md:text-base text-white/60 leading-relaxed">
              {pushStatus === "denied" ? (
                <>
                  Notifications are blocked for this site on this phone. Allow them in your
                  phone&apos;s or browser&apos;s site settings, then go to <Ui>Account</Ui> and
                  tap <Ui>Turn on notifications</Ui>.
                </>
              ) : (
                <>
                  Open the app from your home screen, go to <Ui>Account</Ui> and tap{" "}
                  <Ui>Turn on notifications</Ui>, then <Ui>Allow</Ui>. You&apos;ll get a nudge
                  when a game weekend is coming up.
                </>
              )}
            </p>

            <ol className="mt-4 flex flex-wrap items-center gap-2" aria-label="Notification steps">
              {NOTIFICATION_FLOW.map((step, i) => (
                <motion.li
                  key={step.label}
                  initial={{ opacity: 0, scale: 0.9 }}
                  animate={{ opacity: 1, scale: 1 }}
                  transition={{ delay: 0.45 + i * 0.08 }}
                  className="flex items-center gap-2"
                >
                  <span className="inline-flex items-center gap-1.5 rounded-lg border border-white/10 bg-black/30 px-3 py-2 text-xs font-bold text-white/85">
                    <step.icon size={14} className="text-[#39FF14]" aria-hidden="true" />
                    {step.label}
                  </span>
                  {i < NOTIFICATION_FLOW.length - 1 && (
                    <ArrowRight size={14} className="text-white/50" aria-hidden="true" />
                  )}
                </motion.li>
              ))}
            </ol>

            <div className="mt-5 flex flex-col sm:flex-row sm:items-center gap-3">
              <Link
                href="/account"
                className="inline-flex items-center justify-center gap-1.5 px-5 py-3 rounded-lg bg-[#39FF14]/20 hover:bg-[#39FF14]/30 border border-[#39FF14]/50 text-[#39FF14] font-black uppercase text-xs tracking-widest transition-all hover:shadow-[0_0_20px_rgba(57,255,20,0.4)]"
              >
                Go to Account
                <ArrowRight size={14} />
              </Link>
              <p className="text-xs text-white/55 leading-relaxed">
                On iPhone this only works in the home-screen app, not in a Safari tab, and needs
                iOS 16.4 or newer.
              </p>
            </div>
            </>
            )}
          </div>
        </motion.section>
        )}
      </div>
    </main>
  );
}

function PlatformSwitch({
  value,
  detected,
  onChange,
}: {
  value: Platform | null;
  detected: Platform | null;
  onChange: (p: Platform) => void;
}) {
  const compact = value !== null;
  return (
    <motion.div
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.4, ease: "easeOut", delay: 0.1 }}
      className="mb-4"
    >
      {!compact && (
        <p className="mb-3 text-sm text-white/60">Which phone do you have?</p>
      )}
      <div role="group" aria-label="Choose your phone" className="grid grid-cols-2 gap-3">
        {PLATFORMS.map((p) => {
          const active = value === p.id;
          return (
            <button
              key={p.id}
              type="button"
              aria-pressed={active}
              onClick={() => onChange(p.id)}
              className={`relative flex items-center justify-center gap-2 rounded-2xl border backdrop-blur-xl font-black uppercase tracking-tight transition-[border-color,box-shadow,background-color,padding] duration-300 ${
                compact ? "min-h-14 px-3 py-3 text-base" : "min-h-32 flex-col px-3 py-6 text-xl"
              } ${
                active
                  ? "border-[#39FF14]/50 bg-[#39FF14]/15 text-[#39FF14] shadow-[0_0_30px_rgba(57,255,20,0.18)]"
                  : "border-white/10 bg-white/5 text-white/70 hover:border-white/25 hover:text-white"
              }`}
            >
              <p.icon size={compact ? 20 : 32} className="text-[#39FF14]" aria-hidden="true" />
              <span>{p.label}</span>
              {!compact && (
                <span className="text-xs font-bold tracking-widest text-white/55">{p.hint}</span>
              )}
              {detected === p.id && !compact && (
                <span className="absolute top-2 right-2 text-xs font-black tracking-widest uppercase text-[#39FF14] bg-[#39FF14]/10 border border-[#39FF14]/30 rounded px-1.5 py-0.5">
                  This device
                </span>
              )}
            </button>
          );
        })}
      </div>
    </motion.div>
  );
}

/** Chromium's one-tap install; renders nothing until the browser offers it. */
function OneTapInstall() {
  const available = useCanOneTapInstall();
  if (!available) return null;
  return (
    <motion.button
      type="button"
      onClick={runInstallPrompt}
      initial={{ opacity: 0, scale: 0.96 }}
      animate={{ opacity: 1, scale: 1 }}
      className="mb-5 flex w-full min-h-14 items-center justify-center gap-2 rounded-xl bg-[#39FF14]/20 hover:bg-[#39FF14]/30 border border-[#39FF14]/50 text-[#39FF14] font-black uppercase text-sm tracking-widest transition-all hover:shadow-[0_0_20px_rgba(57,255,20,0.4)]"
    >
      <Download size={18} aria-hidden="true" />
      Install app
    </motion.button>
  );
}

function PlatformPanel({
  eyebrow,
  title,
  steps,
  thisDevice,
  footer,
  action,
  other,
  onSwitch,
}: {
  eyebrow: string;
  title: string;
  steps: Step[];
  thisDevice: boolean;
  footer?: ReactNode;
  action?: ReactNode;
  other: { label: string; to: Platform };
  onSwitch: (p: Platform) => void;
}) {
  return (
    <motion.section
      initial={{ opacity: 0, y: 16 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: -8, transition: { duration: 0.15 } }}
      transition={{ duration: 0.3, ease: "easeOut" }}
      className={`relative rounded-2xl border bg-white/5 backdrop-blur-xl p-5 md:p-6 ${
        thisDevice
          ? "border-[#39FF14]/40 shadow-[0_0_30px_rgba(57,255,20,0.12)]"
          : "border-white/10"
      }`}
    >
      <div className="flex items-center gap-3 mb-5">
        <div className="flex-1 min-w-0">
          <p className="text-xs font-black tracking-widest uppercase text-white/55">
            {eyebrow}
          </p>
          <h2 className="text-lg md:text-xl font-black tracking-tight uppercase leading-tight">
            {title}
          </h2>
        </div>
        {thisDevice && (
          <span className="text-xs font-black tracking-widest uppercase text-[#39FF14] bg-[#39FF14]/10 border border-[#39FF14]/30 rounded px-1.5 py-0.5 shrink-0">
            This device
          </span>
        )}
      </div>

      {action}

      <ol className="space-y-4">
        {steps.map((step, i) => (
          <motion.li
            key={step.title}
            initial={{ opacity: 0, x: -8 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ delay: 0.08 + i * 0.06 }}
            className="flex items-start gap-3"
          >
            <div className="relative shrink-0">
              <span className="flex items-center justify-center w-10 h-10 rounded-xl border border-[#39FF14]/30 bg-[#39FF14]/10 text-[#39FF14]">
                <step.icon size={18} aria-hidden="true" />
              </span>
              <span className="absolute -top-1.5 -left-1.5 flex items-center justify-center w-5 h-5 rounded-full border border-[#39FF14]/50 bg-[#0E1117] font-mono text-xs font-black text-[#39FF14]">
                {i + 1}
              </span>
            </div>
            <div className="min-w-0 pt-0.5">
              <h3 className="text-sm md:text-base font-bold text-white leading-snug">
                {step.title}
              </h3>
              <p className="text-xs md:text-sm text-white/60 leading-relaxed mt-0.5">
                {step.body}
              </p>
              {step.visual}
            </div>
          </motion.li>
        ))}
      </ol>
      {footer}
      <button
        type="button"
        onClick={() => onSwitch(other.to)}
        className="mt-5 w-full min-h-12 rounded-xl border border-white/10 text-xs font-bold text-white/65 hover:text-white hover:border-white/25 transition-colors"
      >
        {other.label}
      </button>
    </motion.section>
  );
}

/** One-off tweak that turns five taps into three on every future install. */
function PinTip() {
  return (
    <div className="mt-5 rounded-xl border border-cyan-400/25 bg-cyan-400/5 p-3.5">
      <div className="flex items-center gap-2">
        <Pin size={14} className="text-cyan-400 shrink-0" aria-hidden="true" />
        <p className="text-xs font-black tracking-widest uppercase text-cyan-400">
          Make it quicker next time
        </p>
      </div>
      <p className="mt-1.5 text-xs md:text-sm text-white/65 leading-relaxed">
        In the share sheet, tap <Ui>View More</Ui>, scroll to the bottom and tap{" "}
        <Ui>Edit Actions</Ui>. Tap the green <Ui>+</Ui> next to <Ui>Add to Home Screen</Ui>{" "}
        to add it to your favourites, then <Ui>Done</Ui>. From then on it&apos;s right at the
        top of Share, no View More needed.
      </p>
      <PinActionVisual />
    </div>
  );
}

type Banner = {
  icon: ComponentType<LucideProps>;
  title: string;
  body: string;
  tone: string;
  iconTone: string;
};

const BANNERS: Partial<Record<InstallEnvironment, Banner>> = {
  installed: {
    icon: CircleCheck,
    title: "You're in the app",
    body: "Last step: turn on notifications so you get game-weekend reminders.",
    tone: "border-[#39FF14]/40 bg-[#39FF14]/10",
    iconTone: "text-[#39FF14]",
  },
  "ios-in-app": {
    icon: Compass,
    title: "Open this page in Safari first",
    body: "You're in another app's built-in browser, which can't add to your home screen.",
    tone: "border-yellow-400/40 bg-yellow-400/10",
    iconTone: "text-yellow-400",
  },
  desktop: {
    icon: MonitorSmartphone,
    title: "On a computer?",
    body: "These steps are for your phone. Open this page there.",
    tone: "border-cyan-400/40 bg-cyan-400/10",
    iconTone: "text-cyan-400",
  },
};

function StatusBanner({
  env,
  pushStatus,
}: {
  env: InstallEnvironment | null;
  pushStatus: PushStatus;
}) {
  const [safariFailed, setSafariFailed] = useState(false);
  const banner = env ? BANNERS[env] : undefined;
  if (!banner) return null;
  const Icon = banner.icon;
  const inApp = env === "ios-in-app";
  // Name the app when we can ("You're in WhatsApp's built-in browser…").
  const app = inApp ? iosAppName() : null;
  const body = app
    ? `You're in ${app}'s built-in browser, which can't add to your home screen.`
    : env === "installed" && pushStatus === "on"
      ? "Notifications are on, so you're all set for game-weekend reminders."
      : env === "installed" && pushStatus === "checking"
        ? "Checking your notification settings…"
        : banner.body;

  const onCopy = async () => {
    if (await copySiteLink("/install")) {
      toast.success("Link copied", {
        description:
          env === "desktop" ? "Send it to your phone." : "Open Safari and paste it into the address bar.",
      });
    } else {
      toast.error("Couldn't copy the link", {
        description: `Go to ${window.location.host}/install instead.`,
      });
    }
  };

  const onOpenSafari = async () => {
    const opened = await openInSafari("/install");
    if (!opened) {
      setSafariFailed(true);
      toast.message("Safari didn't open", {
        description: app
          ? `Tap ••• or the compass in ${app} and pick Open in Safari, or copy the link.`
          : "Look for Open in Safari in this app's ••• menu, or copy the link.",
      });
    }
  };

  const buttonClass =
    "inline-flex items-center justify-center gap-1.5 rounded-lg px-4 py-2.5 text-xs font-black tracking-widest uppercase shrink-0 transition-colors";

  return (
    <motion.div
      initial={{ opacity: 0, y: -8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.25 }}
      className={`flex flex-col sm:flex-row sm:items-center gap-3 rounded-2xl border backdrop-blur-xl px-4 md:px-5 py-3 md:py-4 mb-4 ${banner.tone}`}
    >
      <div className="flex items-center gap-3 flex-1 min-w-0">
        <Icon size={20} className={`shrink-0 ${banner.iconTone}`} />
        <div className="min-w-0">
          <p className="text-xs font-black tracking-widest uppercase text-white/80">
            {banner.title}
          </p>
          <p className="text-sm text-white/60">{body}</p>
          {inApp && safariFailed && (
            <p className="text-xs text-white/60 mt-1">
              Most apps have <Ui>Open in Safari</Ui> (or <Ui>Open in browser</Ui>) in their{" "}
              <Ui>•••</Ui> or share menu.
            </p>
          )}
        </div>
      </div>
      {env === "installed" ? (
        <Link
          href="/account"
          className="inline-flex items-center justify-center gap-1 text-xs font-black tracking-widest uppercase text-[#39FF14] shrink-0"
        >
          Account
          <ArrowRight size={14} />
        </Link>
      ) : inApp ? (
        <div className="flex gap-2 shrink-0">
          <button
            type="button"
            onClick={onOpenSafari}
            className={`${buttonClass} bg-yellow-400/20 hover:bg-yellow-400/30 border border-yellow-400/50 text-yellow-300`}
          >
            <Compass size={14} />
            Open in Safari
          </button>
          <button
            type="button"
            onClick={onCopy}
            className={`${buttonClass} border border-white/15 text-white/70 hover:text-white`}
          >
            <Copy size={14} />
            Copy link
          </button>
        </div>
      ) : (
        <button type="button" onClick={onCopy} className={`${buttonClass} ${banner.iconTone}`}>
          <Copy size={14} />
          Copy link
        </button>
      )}
    </motion.div>
  );
}
