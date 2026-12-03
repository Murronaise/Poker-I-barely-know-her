import type { Metadata } from "next";

// Metadata only: sets the browser-tab / home-screen title for this section
// ("Players | Poker Tracker" via the root template). Renders children as-is.
export const metadata: Metadata = {
  title: "Players",
};

export default function PlayersLayout({ children }: { children: React.ReactNode }) {
  return children;
}
