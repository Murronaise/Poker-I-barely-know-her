"use client";

// Body of /install. Two big choices, iPhone or Android, and only that phone's
// steps are shown. After hydration the visitor's device pre-selects one (a
// computer gets neither, just the two choices), and a segmented toggle stays
// at the top to switch. iPhone users in Chrome/Edge/Firefox get that browser's
// steps, Chromium shows a one-tap Install button, and people who are already
// in the installed app, inside another app's built-in browser (WhatsApp,
// Instagram…), or on a computer get a banner aimed at them.

import { useState, type ComponentType, type CSSProperties, type ReactNode } from "react";
import Image from "next/image";
import Link from "@/lib/groups/nav";
import { AnimatePresence, motion } from "framer-motion";
import {
  ArrowRight,
  BellRing,
  Brass,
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
} from "@/components/icons";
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
import { GO, SMALL, SMALL_GO, WORDS, choice } from "@/components/vault/kit";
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
  return <span className="font-semibold text-white">{children}</span>;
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
        (your choice, under <Ui>Settings → Safari → Tab Bar</Ui>). Either way, the button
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
  { icon: CircleUser, label: "Me" },
  { icon: BellRing, label: "Turn on notifications" },
  { icon: CircleCheck, label: "Allow" },
];

type Platform = "iphone" | "android";

const PLATFORMS: { id: Platform; label: string; hint: string; icon: ComponentType<LucideProps> }[] = [
  { id: "iphone", label: "iPhone", hint: "Or iPad, in Safari", icon: Smartphone },
  { id: "android", label: "Android", hint: "In Chrome", icon: TabletSmartphone },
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
    <main className="flex-1 bg-[#070909] text-white safe-pb md:min-h-0 md:overflow-auto">
      <div className="mx-auto w-full max-w-[520px] px-5 pb-8 pt-3">
        <BackLink fallbackHref="/" fallbackLabel="Home" className="mb-3" />
        {/* Hero */}
        <header className="mb-4 flex items-start gap-4">
          <div className="rise-in shrink-0">
            <Image
              src="/icons/icon-192.png"
              alt="The app's icon"
              width={72}
              height={72}
              className="rounded-2xl"
            />
          </div>
          <div className="min-w-0">
            <h1 className="text-[26px] font-bold leading-tight">Get the app</h1>
            <p className="mt-1 text-[17px] leading-snug text-[#C9C4B8]">
              Put it on your home screen. It opens full-screen like a real app, and
              it&apos;s how you get game-weekend reminders.
            </p>
          </div>
        </header>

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
          className="mt-4 border-t border-[#59636B]/60 pt-5"
        >
          <div>
            <div className="mb-2 flex items-center gap-3">
              <Brass name="bell" size={28} />
              <div className="min-w-0">
                <h2
                  id="install-notifications"
                  className="text-[22px] font-bold leading-tight"
                >
                  {pushOn ? "Notifications are on" : "Turn on notifications"}
                </h2>
              </div>
            </div>

            {pushOn ? (
              <>
                <p className="text-[17px] leading-snug text-[#C9C4B8]">
                  This phone will get a nudge when a game weekend is coming up. You can switch
                  them off any time on the <Ui>Me</Ui> page.
                </p>
                <div className="mt-5">
                  <Link
                    href="/account"
                    className={`${GO} w-full`}
                  >
                    Notification settings
                  </Link>
                </div>
              </>
            ) : (
            <>
            <p className="text-[17px] leading-snug text-[#C9C4B8]">
              {pushStatus === "denied" ? (
                <>
                  This phone is blocking them. Allow notifications for this site in your
                  browser&apos;s settings, then come back to the <Ui>Me</Ui> page and tap{" "}
                  <Ui>Turn on notifications</Ui>.
                </>
              ) : (
                <>
                  Open the app from your home screen, go to <Ui>Me</Ui> and tap{" "}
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
                  <span className="inline-flex items-center gap-1.5 text-[15px] font-bold">
                    <step.icon size={20} aria-hidden="true" />
                    {step.label}
                  </span>
                  {i < NOTIFICATION_FLOW.length - 1 && (
                    <ArrowRight size={16} className="text-white/60" aria-hidden="true" />
                  )}
                </motion.li>
              ))}
            </ol>

            <div className="mt-4 flex flex-col gap-3">
              <Link
                href="/account"
                className={`${GO} w-full`}
              >
                Go to Me
              </Link>
              <p className="text-[15px] leading-snug text-[#C9C4B8]">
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
    <div className="rise-in mb-4" style={{ "--rise-delay": "100ms" } as CSSProperties}>
      {!compact && (
        <p className="mb-3 text-[19px] font-bold">Which phone do you have?</p>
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
              className={`${choice(active)} relative flex items-center justify-center gap-2 !text-[17px] ${compact ? "min-h-12" : "min-h-32 flex-col px-3 py-5 !text-[22px]"}`}
            >
              <p.icon size={compact ? 22 : 34} aria-hidden="true" />
              <span>{p.label}</span>
              {!compact && <span className="text-[15px] font-medium text-[#C9C4B8]">{p.hint}</span>}
              {detected === p.id && !compact && <span className="text-[14px] font-bold">This one</span>}
            </button>
          );
        })}
      </div>
    </div>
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
      className={`${GO} mb-4 w-full`}
    >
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
      className="pt-2"
    >
      <div className="mb-2 flex items-baseline justify-between gap-3">
        <h2 className="text-[22px] font-bold leading-tight">{title}</h2>
        <p className="text-[15px] font-semibold text-[#C9C4B8]">{thisDevice ? `${eyebrow}, this device` : eyebrow}</p>
      </div>

      {action}

      <ol>
        {steps.map((step, i) => (
          <li key={step.title} className="flex items-start gap-3.5 border-b border-white/[0.08] py-3.5">
            <step.icon size={28} className="shrink-0" aria-hidden="true" />
            <div className="min-w-0">
              <h3 className="text-[17px] font-bold leading-tight">{i + 1}. {step.title}</h3>
              <p className="mt-1 text-[15px] leading-snug text-[#C9C4B8]">{step.body}</p>
              {step.visual}
            </div>
          </li>
        ))}
      </ol>
      {footer}
      <button
        type="button"
        onClick={() => onSwitch(other.to)}
        className={`${WORDS} mt-3 w-full justify-center`}
      >
        {other.label}
      </button>
    </motion.section>
  );
}

/** One-off tweak that turns five taps into three on every future install. */
function PinTip() {
  return (
    <div className="flex items-start gap-3.5 border-b border-white/[0.08] py-3.5">
      <Pin size={28} className="shrink-0" aria-hidden="true" />
      <div className="min-w-0">
        <p className="text-[17px] font-bold leading-tight">Make it quicker next time</p>
        <p className="mt-1 text-[15px] leading-snug text-[#C9C4B8]">
          In the share sheet, tap <Ui>View More</Ui>, scroll to the bottom and tap{" "}
          <Ui>Edit Actions</Ui>. Tap the green <Ui>+</Ui> next to <Ui>Add to Home Screen</Ui>{" "}
          to add it to your favourites, then <Ui>Done</Ui>. From then on it&apos;s right at the
          top of Share, no View More needed.
        </p>
        <PinActionVisual />
      </div>
    </div>
  );
}

type Banner = {
  icon: ComponentType<LucideProps>;
  title: string;
  body: string;
};

const BANNERS: Partial<Record<InstallEnvironment, Banner>> = {
  installed: {
    icon: CircleCheck,
    title: "You're in the app",
    body: "Last step: turn on notifications so you get game-weekend reminders.",
  },
  "ios-in-app": {
    icon: Compass,
    title: "Open this page in Safari first",
    body: "You're in another app's built-in browser, which can't add to your home screen.",
  },
  desktop: {
    icon: MonitorSmartphone,
    title: "On a computer?",
    body: "These steps are for your phone. Open this page there.",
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

  return (
    <motion.div
      initial={{ opacity: 0, y: -8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.25 }}
      className="mb-5 border-y border-[#93692F] py-3.5"
    >
      <div className="flex items-center gap-3.5">
        <Icon size={28} className="shrink-0" aria-hidden="true" />
        <div className="min-w-0">
          <p className="text-[17px] font-bold leading-tight">{banner.title}</p>
          <p className="mt-0.5 text-[15px] leading-snug text-[#C9C4B8]">{body}</p>
          {inApp && safariFailed && (
            <p className="mt-1 text-[15px] leading-snug text-[#C9C4B8]">
              Most apps have <Ui>Open in Safari</Ui> (or <Ui>Open in browser</Ui>) in their{" "}
              <Ui>•••</Ui> or share menu.
            </p>
          )}
        </div>
      </div>
      {env === "installed" ? (
        <Link
          href="/account"
          className={`${WORDS} ml-[42px]`}
        >
          Go to Me
        </Link>
      ) : inApp ? (
        <div className="mt-3 flex flex-wrap gap-2">
          <button
            type="button"
            onClick={onOpenSafari}
            className={SMALL_GO}
          >
            <Compass size={18} aria-hidden="true" />
            Open in Safari
          </button>
          <button
            type="button"
            onClick={onCopy}
            className={SMALL}
          >
            <Copy size={18} aria-hidden="true" />
            Copy link
          </button>
        </div>
      ) : (
        <button type="button" onClick={onCopy} className={`${SMALL} mt-3`}>
          <Copy size={18} aria-hidden="true" />
          Copy link
        </button>
      )}
    </motion.div>
  );
}
