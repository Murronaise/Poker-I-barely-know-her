import type { Metadata } from "next";

// Metadata only: sets the browser-tab / home-screen title for this section
// ("Admin | Poker Tracker" via the root template). Renders children as-is.
export const metadata: Metadata = {
  title: "Admin",
};

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  return children;
}
