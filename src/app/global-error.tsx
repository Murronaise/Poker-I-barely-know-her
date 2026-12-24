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
          background: "#0E1117",
          color: "#FAFAFA",
          fontFamily: "system-ui, -apple-system, sans-serif",
        }}
      >
        <div
          style={{
            maxWidth: 420,
            width: "100%",
            textAlign: "center",
            background: "rgba(255,255,255,0.05)",
            border: "1px solid rgba(239,68,68,0.2)",
            borderRadius: 24,
            padding: "2.5rem",
          }}
        >
          <h1
            style={{
              fontSize: "1.75rem",
              fontWeight: 900,
              textTransform: "uppercase",
              letterSpacing: "0.05em",
              color: "rgba(255,255,255,0.9)",
              marginBottom: "0.5rem",
            }}
          >
            Well, that&apos;s broken
          </h1>
          <p style={{ color: "rgba(255,255,255,0.5)", marginBottom: "2rem" }}>
            Poker Tracker didn&apos;t load. Try it again, and if it keeps happening, tell the host.
          </p>
          <button
            onClick={() => (isMissingPart(error) ? void freshStart(true) : reset())}
            style={{
              display: "inline-flex",
              alignItems: "center",
              gap: 8,
              padding: "0.75rem 1.5rem",
              background: "rgba(57,255,20,0.1)",
              border: "1px solid rgba(57,255,20,0.4)",
              color: "#39FF14",
              fontWeight: 900,
              textTransform: "uppercase",
              letterSpacing: "0.05em",
              borderRadius: 16,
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
