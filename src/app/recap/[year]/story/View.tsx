import { drawForGroup } from "@/lib/groups/settings-db";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import RecapStoryPlayer from "@/components/recap-story/RecapStoryPlayer";
import { buildRecapStory, photosOf } from "@/lib/recap-story";
import { getSharedData } from "@/lib/shared-data";

type Props = { params: Promise<{ year: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { year } = await params;
  // The link preview (title, picture) comes from the recap's own layout.
  return { title: { absolute: `${/^\d{4}$/.test(year) ? `${year} Story` : "Story"} | Poker Tracker` } };
}

export default async function RecapStoryPage({ params, groupId }: Props & { groupId: string }) {
  await drawForGroup(groupId);
  const { year: yearParam } = await params;
  const year = /^\d{4}$/.test(yearParam) ? Number(yearParam) : NaN;
  if (!(year >= 2000 && year <= 2100)) notFound();

  const { statGames, pointsNights, avatarMap } = await getSharedData(groupId);
  const story = buildRecapStory(statGames, year, new Date(), pointsNights);
  if (!story) notFound();

  // Only the people in it.
  const everyone = photosOf(avatarMap);
  const photos: Record<string, string> = {};
  for (const name of [...story.players, ...story.questions.flatMap((q) => q.names)]) {
    const url = everyone[name.toLowerCase()];
    if (url) photos[name.toLowerCase()] = url;
  }

  return <RecapStoryPlayer story={story} photos={photos} />;
}
