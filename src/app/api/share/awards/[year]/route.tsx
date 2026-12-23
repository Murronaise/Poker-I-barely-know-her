import { ImageResponse } from "next/og";
import { DefaultCard, ogOptions } from "@/lib/og";
import { fetchAllGamesForOg } from "@/lib/og-data";
import { computeAwards } from "@/lib/awards";
import { awardsPoster } from "@/lib/awards-poster";

// The year's awards as a picture to share: GET /api/share/awards/<year>.
// Public on purpose: it only shows what the public recap page shows.
export const dynamic = "force-dynamic";

const SIZE = { width: 1080, height: 1350 };
const MAX_AWARDS = 8;

export async function GET(_req: Request, { params }: { params: Promise<{ year: string }> }) {
  const { year: yearParam } = await params;
  const year = /^\d{4}$/.test(yearParam) ? parseInt(yearParam, 10) : NaN;
  const notFound = async () =>
    new ImageResponse(<DefaultCard />, { ...(await ogOptions()), ...SIZE, status: 404 });
  if (!Number.isFinite(year) || year < 2000 || year > 2100) return notFound();

  const games = await fetchAllGamesForOg().catch(() => null);
  if (!games) return notFound();
  let night;
  try {
    night = computeAwards(games, year, new Date());
  } catch {
    return notFound();
  }
  if (night.awards.length === 0) return notFound();

  return awardsPoster({
    title: [String(year), "Awards"],
    note: `${night.gameCount} night${night.gameCount === 1 ? "" : "s"}`,
    awards: night.awards.slice(0, MAX_AWARDS),
  });
}
