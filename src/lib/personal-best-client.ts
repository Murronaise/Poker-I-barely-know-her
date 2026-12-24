import { askSite } from "@/lib/groups/ask-site";

// Browser side of the "personal best" push (see /api/push/personal-best).

/**
 * Fire-and-forget: after a game is saved, ask the server to push a
 * congratulation to anyone whose result is a new personal best. Never throws
 * and never blocks ending the game; the server checks the caller is an admin
 * and only ever sends once per game.
 */
export function notifyPersonalBests(gameId: string): void {
  if (typeof window === "undefined") return;
  try {
    void askSite("/api/push/personal-best", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ gameId }),
      // Let it finish even if the host navigates away right after End Game.
      keepalive: true,
    })
      .then(async (res) => {
        if (res.ok) return;
        const detail = (await res.json().catch(() => null)) as { error?: string } | null;
        console.warn("[finalize] personal-best push not sent", res.status, detail?.error ?? "");
      })
      .catch((err) => {
        console.warn("[finalize] personal-best push request failed", err);
      });
  } catch (err) {
    console.warn("[finalize] personal-best push request failed", err);
  }
}
