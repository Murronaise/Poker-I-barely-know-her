import type { Metadata } from "next";

// Metadata only: sets the browser-tab / home-screen title for this section
// ("Stats | Poker Tracker" via the root template). Renders children as-is.
export const metadata: Metadata = {
  title: "Stats",
};

export default function StatsLayout({ children }: { children: React.ReactNode }) {
  return children;
}
