import type { Metadata } from "next";

// Metadata only: "Rivals | Poker Tracker" via the root template.
export const metadata: Metadata = {
  title: "Rivals",
};

export default function RivalsLayout({ children }: { children: React.ReactNode }) {
  return children;
}
