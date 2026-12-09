import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Live Game TV",
  // The link carries a key; keep it out of search results.
  robots: { index: false, follow: false },
  referrer: "no-referrer",
};

// TV mode owns the whole screen. The root layout renders the nav bar, footer,
// tab bar and install prompt around every page and a route layout can't
// remove them, so this covers them with a fixed full-viewport stage instead.
export default function TvLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="fixed inset-0 z-[300] overflow-hidden bg-[#0E1117]">{children}</div>
  );
}
