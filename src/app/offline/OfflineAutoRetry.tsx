"use client";

// When the service worker serves the offline screen in place of a page that
// failed to load, the address is still that page's URL. As soon as the
// connection comes back, reload it so the person lands where they were going.
// (On /offline itself there is nothing to retry.)

import { useEffect } from "react";

export default function OfflineAutoRetry() {
  useEffect(() => {
    const retry = () => {
      if (window.location.pathname !== "/offline") window.location.reload();
    };
    window.addEventListener("online", retry);
    return () => window.removeEventListener("online", retry);
  }, []);

  return null;
}
