"use client";

import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import Link from "next/link";
import SceneScreen, { sceneMainAction, sceneOtherAction } from "@/components/SceneScreen";
import { reportClientError } from "@/lib/report-client-error";
import { freshStart, isMissingPart } from "@/lib/stale-app";
import { useBackOnline } from "@/lib/use-back-online";

export default function GlobalError({
  error,
  reset,
  unstable_retry,
}: {
  error: Error & { digest?: string };
  reset: () => void;
  /** Re-fetches the server data and re-renders (plain reset() would not). */
  unstable_retry?: () => void;
}) {
  const pathname = usePathname();
  const missingPart = isMissingPart(error);
  const [outcome, setOutcome] = useState<Awaited<ReturnType<typeof freshStart>> | null>(null);
  const noSignal = outcome === "no-signal";
  const newest = (asked: boolean) => void freshStart(asked).then(setOutcome);
  useEffect(() => {
    let gone = false;
    console.error(error);
    if (!isMissingPart(error)) return reportClientError(error, pathname);
    void freshStart().then((what) => {
      if (gone) return;
      setOutcome(what);
      // A new page didn't help, so it isn't an update: that's worth telling a host.
      if (what === "just-did") reportClientError(error, pathname);
    });
    return () => {
      gone = true;
    };
  }, [error, pathname]);
  useBackOnline(missingPart, () => newest(false));

  // "just-did": a new page didn't help, so own up to it being broken.
  if (missingPart && outcome !== "just-did") {
    return (
      <SceneScreen
        picture={noSignal ? "scene-offline" : "scene-broken"}
        eyebrow={noSignal ? "No signal" : "One moment"}
        title={noSignal ? "You're offline" : "Getting the newest version"}
        actions={
          <button type="button" onClick={() => newest(true)} className={sceneMainAction}>
            Try now
          </button>
        }
      >
        <p>
          {noSignal
            ? "That needs a signal to open. It'll carry on by itself when yours is back."
            : "The app's been updated since you opened it. It'll carry on by itself in a moment."}
        </p>
      </SceneScreen>
    );
  }

  return (
    <SceneScreen
      picture="scene-broken"
      eyebrow="Something went wrong"
      title="Well, that's broken"
      actions={
        <>
          <button type="button" onClick={() => (missingPart ? newest(true) : (unstable_retry ?? reset)())} className={sceneMainAction}>
            Try again
          </button>
          <Link href="/" className={sceneOtherAction}>
            Home
          </Link>
        </>
      }
    >
      <p>This page didn&apos;t load. Try it again, and if it keeps happening, tell the host.</p>
    </SceneScreen>
  );
}
