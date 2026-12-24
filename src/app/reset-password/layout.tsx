import type { Metadata } from "next";

// Metadata only: sets the browser-tab / home-screen title for this section
// ("Reset password | Poker Tracker" via the root template). Renders children as-is.
export const metadata: Metadata = {
  title: "Reset password",
};

export default function ResetPasswordLayout({ children }: { children: React.ReactNode }) {
  return children;
}
