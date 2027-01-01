"use client";

// Catches a crash in the root layout itself (or in error.tsx), which
// error.tsx alone can't — Next.js only reaches here for that case, so this
// needs its own <html>/<body> (the root layout is gone). Keep this file
// free of anything that could itself fail (data fetches, heavy providers).

import { useEffect } from "react";
import { reportClientError } from "@/lib/report-client-error";
import { freshStart, isMissingPart } from "@/lib/stale-app";

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error(error);
    // No router context here (this replaces the root layout entirely), so
    // read the path straight off the browser instead of usePathname.
    const report = () => reportClientError(error, window.location.pathname);
    // Part of the app couldn't be fetched, most likely after an update: a new page puts it right.
    if (isMissingPart(error)) void freshStart().then((what) => what === "just-did" && report());
    else report();
  }, [error]);

  return (
    <html lang="en">
      <body
        style={{
          minHeight: "100dvh",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          padding: "2.5rem 1.5rem",
          background: "#070909",
          color: "#FBF2E0",
          fontFamily: "system-ui, -apple-system, sans-serif",
        }}
      >
        <div
          style={{
            maxWidth: 420,
            width: "100%",
            textAlign: "center",
          }}
        >
          <h1
            style={{
              fontSize: 26,
              fontWeight: 700,
              marginBottom: "0.5rem",
            }}
          >
            Well, that&apos;s broken
          </h1>
          <p style={{ fontSize: 17, lineHeight: 1.4, color: "#C9C4B8", marginBottom: "2rem" }}>
            The app didn&apos;t load. Try it again, and if it keeps happening, tell the host.
          </p>
          <button
            onClick={() => (isMissingPart(error) ? void freshStart(true) : reset())}
            style={{
              width: "100%",
              minHeight: 48,
              background: "none",
              border: "2px solid #7DFF62",
              color: "#7DFF62",
              font: "inherit",
              fontSize: 17,
              fontWeight: 700,
              borderRadius: 999,
              cursor: "pointer",
            }}
          >
            Try again
          </button>
        </div>
      </body>
    </html>
  );
}
