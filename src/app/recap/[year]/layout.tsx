import type { Metadata } from "next";

// Metadata only: "2025 Recap | Poker Tracker". The page validates the year
// (and 404s on a bad one); this just avoids putting junk in the title.
export async function generateMetadata({
  params,
}: {
  params: Promise<{ year: string }>;
}): Promise<Metadata> {
  const { year } = await params;
  return { title: /^\d{4}$/.test(year) ? `${year} Recap` : "Recap" };
}

export default function RecapLayout({ children }: { children: React.ReactNode }) {
  return children;
}
