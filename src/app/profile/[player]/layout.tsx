import type { Metadata } from "next";

// Metadata only: titles the tab with the player's name, e.g. "John Doe |
// Poker Tracker". The URL slug is the lowercased name with spaces turned into
// hyphens (profileSlug in src/lib/registered-players.ts), so undo that here.
// No data fetching: a bad slug still gets a harmless title, and the page
// itself decides whether the player exists.

function playerTitle(slug: string): string {
  let name = slug;
  try {
    name = decodeURIComponent(slug);
  } catch {
    // Malformed escape sequence; fall back to the raw slug.
  }
  name = name.replace(/[-_]+/g, " ").replace(/\s+/g, " ").trim();
  if (!name) return "Player";
  return name.replace(/(^|\s)(\S)/g, (_m, space: string, ch: string) => space + ch.toUpperCase());
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ player: string }>;
}): Promise<Metadata> {
  const { player } = await params;
  const title = playerTitle(player);
  return {
    title,
    openGraph: {
      title: `${title} on Poker Tracker`,
      description: "Nights played, nights won and the running total.",
      type: "website",
      siteName: "Poker Tracker",
    },
  };
}

export default function ProfileLayout({ children }: { children: React.ReactNode }) {
  return children;
}
