import type { Metadata } from "next";
import SpectatorRedirect from "@/components/SpectatorRedirect";

// Sets the browser-tab / home-screen title for this section ("Live Game |
// Poker Tracker" via the root template). SpectatorRedirect sends signed-in
// non-admins from the host screen to the read-only /games/<id>/watch.
export const metadata: Metadata = {
  title: "Live game",
};

export default function LiveGameLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <SpectatorRedirect />
      {children}
    </>
  );
}
