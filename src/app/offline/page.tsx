import type { Metadata } from "next";
import Link from "@/lib/groups/nav";
import SceneScreen, { sceneMainAction, sceneOtherAction } from "@/components/SceneScreen";
import OfflineAutoRetry from "./OfflineAutoRetry";
import OfflineResumeLiveGame from "./OfflineResumeLiveGame";

// Branded "no connection" screen. public/sw.js precaches this page (and the
// CSS / JS / fonts it references) at install time and serves it whenever a
// page load fails for lack of network, so a flaky game-night connection
// never lands on the browser's own error page.
//
// Static on purpose: no data fetching, and entrance animations are plain CSS
// (not Framer `initial` states) so the card is still visible if the page is
// shown before, or without, hydration.

export const metadata: Metadata = {
  title: "Offline",
  robots: { index: false, follow: false },
};

export default function OfflinePage() {
  return (
    <main className="flex flex-1 flex-col min-h-0">
      <OfflineAutoRetry />
      <SceneScreen
        picture="scene-offline"
        eyebrow="No signal at the table"
        title="The line’s gone dead"
        actions={
          <>
            {/* A plain link to the current URL (not a JS button) so retrying
                works even if the app's scripts never loaded. */}
            <a href="" className={sceneMainAction}>
              Try again
            </a>
            <Link href="/" className={sceneOtherAction}>
              Home
            </Link>
          </>
        }
      >
        <p>You’re offline. Check your Wi‑Fi or mobile data. This page reloads by itself once you’re back online.</p>
        <OfflineResumeLiveGame />
      </SceneScreen>
    </main>
  );
}
