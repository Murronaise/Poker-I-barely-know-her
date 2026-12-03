import type { Metadata } from "next";

// Metadata only: sets the browser-tab / home-screen title for this section
// ("Games | Poker Tracker" via the root template). Renders children as-is.
export const metadata: Metadata = {
  title: "Games",
};

export default function GamesLayout({ children }: { children: React.ReactNode }) {
  return children;
}
