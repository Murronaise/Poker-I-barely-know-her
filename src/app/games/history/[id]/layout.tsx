import type { Metadata } from "next";

// Metadata only: sets the browser-tab / home-screen title for this section
// ("Game | Poker Tracker" via the root template). Renders children as-is.
export const metadata: Metadata = {
  title: "Game",
};

export default function GameHistoryLayout({ children }: { children: React.ReactNode }) {
  return children;
}
