import type { Metadata } from "next";

// Metadata only: sets the browser-tab / home-screen title for this section
// ("Live Game | Poker Tracker" via the root template). Renders children as-is.
export const metadata: Metadata = {
  title: "Live Game",
};

export default function LiveGameLayout({ children }: { children: React.ReactNode }) {
  return children;
}
