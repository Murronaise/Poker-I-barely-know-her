import { Suspense } from "react";
import type { Metadata, Viewport } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import { Toaster } from "sonner";
import NavBar from "@/components/NavBar";
import PageMoves from "@/components/PageMoves";
import Footer from "@/components/Footer";
import MotionProvider from "@/components/MotionProvider";
import PollLoginPrompt from "@/components/PollLoginPrompt";
import { GroupChange } from "@/lib/groups/GroupHere";
import { GroupSettings } from "@/lib/groups/GroupSettings";
import { tobysSettings } from "@/lib/groups/settings-db";
import VisitTracker from "@/components/VisitTracker";
import AuthErrorTracker from "@/components/AuthErrorTracker";
import ServiceWorkerRegistration from "@/components/ServiceWorkerRegistration";
import InstallPrompt from "@/components/InstallPrompt";
import BottomTabBar from "@/components/BottomTabBar";
import { FestiveSnow } from "@/components/festive/Festive";
import SignInNudge from "@/components/SignInNudge";
import ConfirmHost from "@/components/ConfirmDialog";
import PullToRefresh from "@/components/PullToRefresh";
import FreshOnReturn from "@/components/FreshOnReturn";
import { SITE_URL } from "@/lib/og";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  // Makes og:image / twitter:image URLs absolute, which WhatsApp needs.
  metadataBase: new URL(SITE_URL),
  title: {
    default: "Poker Tracker: live game nights",
    template: "%s | Poker Tracker",
  },
  description:
    "Game nights, results and leaderboards for our home poker game.",
  applicationName: "Poker Tracker",
  keywords: ["poker", "tracker", "game night", "buy-in", "leaderboard", "home game"],
  manifest: "/manifest.webmanifest",
  // Private club site: keep it out of search engines. Link previews (share
  // images / Open Graph tags) are unaffected.
  robots: { index: false, follow: false },
  // Only `apple` is set here: the app/favicon.ico file convention still adds
  // the favicon <link> on top of this.
  icons: {
    apple: [
      { url: "/icons/apple-touch-icon.png?v=2", sizes: "180x180", type: "image/png" },
    ],
  },
  appleWebApp: {
    capable: true,
    statusBarStyle: "black-translucent",
    title: "Poker Tracker",
  },
  openGraph: {
    title: "Poker Tracker",
    description:
      "Game nights, results and leaderboards for our home poker game.",
    type: "website",
    siteName: "Poker Tracker",
  },
  // Large picture card; the image itself comes from opengraph-image.tsx.
  twitter: {
    card: "summary_large_image",
  },
};

export const viewport: Viewport = {
  themeColor: "#0E1117",
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      className={`${geistSans.variable} ${geistMono.variable} antialiased`}
    >
      <body className="min-h-dvh md:h-dvh md:overflow-hidden overflow-x-hidden flex flex-col bg-[#0E1117] text-[#FAFAFA] safe-px">
        <a
          href="#main-content"
          className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-[200] focus:bg-[#39FF14] focus:text-black focus:font-black focus:px-3 focus:py-2 focus:rounded-md"
        >
          Skip to main content
        </a>
        <GroupSettings code={null} settings={await tobysSettings()}>
        <MotionProvider>
          <NavBar />
          <div id="main-content" className="flex-1 flex flex-col md:min-h-0 md:overflow-hidden">
            <PageMoves>{children}</PageMoves>
          </div>
          <Footer />
          {/* Phones only: fixed tab bar plus an in-flow spacer of the same
              height, so the page and footer always scroll clear of it. */}
          <BottomTabBar />
          <FestiveSnow />
          {/* Installed iPhone app: the status bar is translucent, so keep
              toasts below it. */}
          <Toaster
            theme="dark"
            position="top-center"
            richColors
            offset={{ top: "calc(env(safe-area-inset-top, 0px) + 24px)" }}
            mobileOffset={{ top: "calc(env(safe-area-inset-top, 0px) + 16px)" }}
          />
          <PollLoginPrompt />
          <GroupChange />
          <VisitTracker />
          <Suspense fallback={null}>
            <AuthErrorTracker />
          </Suspense>
          <ServiceWorkerRegistration />
          <InstallPrompt />
          <SignInNudge />
          <PullToRefresh />
          <FreshOnReturn />
          <ConfirmHost />
        </MotionProvider>
        </GroupSettings>
      </body>
    </html>
  );
}
