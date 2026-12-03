import type { Metadata } from "next";

// Metadata only: sets the browser-tab / home-screen title for this section
// ("Reset Password | Poker Tracker" via the root template). Renders children as-is.
export const metadata: Metadata = {
  title: "Reset Password",
};

export default function ResetPasswordLayout({ children }: { children: React.ReactNode }) {
  return children;
}
