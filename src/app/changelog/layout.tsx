import type { Metadata } from "next";

// Metadata only: sets the browser-tab / home-screen title for this section
// ("Changelog | Poker Tracker" via the root template). Renders children as-is.
export const metadata: Metadata = {
  title: "Changelog",
};

export default function ChangelogLayout({ children }: { children: React.ReactNode }) {
  return children;
}
