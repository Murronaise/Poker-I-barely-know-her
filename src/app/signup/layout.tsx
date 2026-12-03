import type { Metadata } from "next";

// Metadata only: sets the browser-tab / home-screen title for this section
// ("Sign Up | Poker Tracker" via the root template). Renders children as-is.
export const metadata: Metadata = {
  title: "Sign Up",
};

export default function SignupLayout({ children }: { children: React.ReactNode }) {
  return children;
}
