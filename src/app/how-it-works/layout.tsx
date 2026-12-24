import type { Metadata } from "next";

// Metadata only: sets the browser-tab title ("How It Works | Poker Tracker"
// via the root template). Renders children as-is.
export const metadata: Metadata = {
  title: "How it works",
  description:
    "A plain-English tour of Poker Tracker: voting on game nights, games locking in, the live table, settling up and the stats.",
};

export default function HowItWorksLayout({ children }: { children: React.ReactNode }) {
  return children;
}
