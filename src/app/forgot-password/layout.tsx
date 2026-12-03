import type { Metadata } from "next";

// Metadata only: sets the browser-tab / home-screen title for this section
// ("Forgot Password | Poker Tracker" via the root template). Renders children as-is.
export const metadata: Metadata = {
  title: "Forgot Password",
};

export default function ForgotPasswordLayout({ children }: { children: React.ReactNode }) {
  return children;
}
