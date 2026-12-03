import type { Metadata } from "next";

// Metadata only: sets the browser-tab / home-screen title for this section
// ("Leaderboards | Poker Tracker" via the root template). Renders children as-is.
export const metadata: Metadata = {
  title: "Leaderboards",
};

export default function LeaderboardsLayout({ children }: { children: React.ReactNode }) {
  return children;
}
