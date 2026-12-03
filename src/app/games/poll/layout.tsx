import type { Metadata } from "next";

// Metadata only: sets the browser-tab / home-screen title for this section
// ("Polls | Poker Tracker" via the root template). Renders children as-is.
export const metadata: Metadata = {
  title: "Polls",
};

export default function PollsLayout({ children }: { children: React.ReactNode }) {
  return children;
}
