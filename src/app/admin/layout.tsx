import type { Metadata } from "next";

// Metadata only: sets the browser-tab / home-screen title for this section
// ("Host tools | Poker Tracker" via the root template). Renders children as-is.
export const metadata: Metadata = {
  title: "Host tools",
};

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  return children;
}
