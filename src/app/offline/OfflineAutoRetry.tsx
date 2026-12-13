"use client";

// When the service worker serves the offline screen in place of a page that
// failed to load, the address is still that page's URL. As soon as the
// connection comes back, reload it so the person lands where they were going.
// (On /offline itself there is nothing to retry.)
//
// Two complementary signals:
//  - the browser's "online" event — cheap, but can be unreliable on a weak
//    signal (it can fire "online" while real requests still fail, or not
//    fire at all in some flaky-signal cases).
//  - a periodic real network probe (a no-store fetch of "/"), which catches
//    the "online" event never firing or lying. Flat 5s interval — no need
//    for backoff on a page this simple.

import { useEffect } from "react";

const PROBE_INTERVAL_MS = 5000;

export default function OfflineAutoRetry() {
  useEffect(() => {
    let cancelled = false;

    const retry = () => {
      if (cancelled) return;
      if (window.location.pathname !== "/offline") window.location.reload();
    };

    window.addEventListener("online", retry);

    const probe = async () => {
      try {
        const res = await fetch("/", { method: "HEAD", cache: "no-store" });
        if (res.ok) retry();
      } catch {
        // Still offline — nothing to do, the interval will try again.
      }
    };
    const intervalId = window.setInterval(probe, PROBE_INTERVAL_MS);

    return () => {
      cancelled = true;
      window.removeEventListener("online", retry);
      window.clearInterval(intervalId);
    };
  }, []);

  return null;
}
