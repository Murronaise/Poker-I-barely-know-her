import type { Metadata } from "next";
import { preload } from "react-dom";

// Sets the browser-tab / home-screen title for this section ("Log in | Poker
// Tracker" via the root template), and gets the door's picture on its way while
// the page is still checking whether they're logged in.
export const metadata: Metadata = {
  title: "Log in",
};

export default function LoginLayout({ children }: { children: React.ReactNode }) {
  preload("/pictures/door.webp", { as: "image", fetchPriority: "high" });
  return children;
}
