import type { Metadata } from "next";

// Metadata only: sets the browser-tab / home-screen title for this section
// ("Account | Poker Tracker" via the root template). Renders children as-is.
export const metadata: Metadata = {
  title: "Account",
};

export default function AccountLayout({ children }: { children: React.ReactNode }) {
  return children;
}
