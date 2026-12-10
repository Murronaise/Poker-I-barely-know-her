import type { Metadata } from "next";

// Metadata only: "2025 Recap | Poker Tracker". The page validates the year
// (and 404s on a bad one); this just avoids putting junk in the title.
export async function generateMetadata({
  params,
}: {
  params: Promise<{ year: string }>;
}): Promise<Metadata> {
  const { year } = await params;
  const title = /^\d{4}$/.test(year) ? `${year} Recap` : "Recap";
  return {
    title,
    openGraph: {
      title: `Poker Tracker: ${title}`,
      description: "The year's awards night, winners, losers and biggest nights.",
      type: "website",
      siteName: "Poker Tracker",
    },
  };
}

export default function RecapLayout({ children }: { children: React.ReactNode }) {
  return children;
}
