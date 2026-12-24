import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Watch live",
  openGraph: {
    title: "Watch the poker live",
    description: "See who's in and what's in the pot. Playing? Ask for a rebuy or send your chip count.",
    type: "website",
    siteName: "Poker Tracker",
  },
};

export default function WatchLiveLayout({ children }: { children: React.ReactNode }) {
  return children;
}
