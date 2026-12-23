"use client";

import { useEffect } from "react";
import { usePathname } from "next/navigation";
import Link from "next/link";
import SceneScreen, { sceneMainAction, sceneOtherAction } from "@/components/SceneScreen";
import { reportClientError } from "@/lib/report-client-error";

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
  useEffect(() => {
    console.error(error);
    reportClientError(error, pathname);
  }, [error, pathname]);

  return (
    <SceneScreen
      picture="scene-broken"
      eyebrow="Something went wrong"
      title="Well, that's broken"
      actions={
        <>
          <button type="button" onClick={() => (unstable_retry ?? reset)()} className={sceneMainAction}>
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
