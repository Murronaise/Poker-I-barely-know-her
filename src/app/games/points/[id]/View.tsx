import { drawForGroup } from "@/lib/groups/settings-db";
import { cache } from "react";
import { notFound } from "next/navigation";
import { wonWords } from "@/lib/winner-words";
import BackLink from "@/components/BackLink";
import PointsPlacings from "@/components/PointsPlacings";
import NightDrawer from "@/components/vault/NightDrawer";
import Row from "@/components/vault/Row";
import { formatDuration, formatGameDate } from "@/lib/format";
import { chipCount, placings, pointsNightDate } from "@/lib/points-night";
import { fetchPointsNight } from "@/lib/points-nights-db";
import { getSharedData } from "@/lib/shared-data";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import DeletePointsNight from "./DeletePointsNight";

// Straight from the database, so it's there the moment it's saved. The link preview and the page share one read.
export const loadNight = cache(async (groupId: string, id: string) => fetchPointsNight(await createSupabaseServerClient(groupId), id));

export default async function PointsNightPage({ groupId, params }: { groupId: string; params: Promise<{ id: string }> }) {
  await drawForGroup(groupId);
  const { id } = await params;
  const [night, { avatarMap }] = await Promise.all([loadNight(groupId, id), getSharedData(groupId)]);
  if (!night) notFound();
  const rows = placings(night.players, night.startingChips);
  const top = rows.filter((r) => r.place === 1).map((r) => r.name);
  const lasted = `${Math.floor(night.minutes / 60)}h ${String(night.minutes % 60).padStart(2, "0")}m`;
  return (
    <main className="flex-1 overflow-x-hidden bg-[#070909] text-white md:min-h-0 md:overflow-y-auto">
      <div className="mx-auto w-full max-w-[520px] pb-8">
        <header className="flex min-h-14 items-center gap-1 pl-1.5 pr-5">
          <BackLink fallbackHref="/games" fallbackLabel="Games" arrow />
          <h1 className="mr-auto whitespace-nowrap text-[22px] font-bold leading-tight max-[359px]:text-[19px]">{formatGameDate(pointsNightDate(night), { weekday: true })}</h1>
          <span className="text-right text-[15px] font-medium leading-tight text-[#C9C4B8]">Points night</span>
        </header>
        <NightDrawer
          rows={rows.map((r) => ({
            name: r.name,
            net: r.chips - r.stacks * night.startingChips,
            chips: r.chips,
            // To the chip in the list underneath.
            words: r.chips >= 10_000 ? `${+(r.chips / 1000).toFixed(1)}k` : r.chips > 0 ? chipCount(r.chips) : r.out ? "Out" : "None",
          }))}
          avatarMap={avatarMap}
          me={[]}
          pot={chipCount(night.startingChips)}
          where={`chips each${night.location ? ` at ${night.location}` : ""}${night.minutes > 0 ? `, ${formatDuration(lasted)}` : ""}`}
        />
        <div className="px-5">
          <h2 className="pb-1.5 text-balance text-[22px] font-bold leading-tight">{wonWords(top)}</h2>
          <PointsPlacings rows={rows} faces={avatarMap} />
          <p className="mb-4 mt-3 text-[15px] font-medium leading-snug text-[#C9C4B8]">No money changed hands, so The Rich List doesn&apos;t count this one.</p>
          <Row icon="ladder" title="Top of the League" detail="Where these points leave everybody" href="/leaderboards?category=the-league" />
          <DeletePointsNight id={night.id} />
        </div>
      </div>
    </main>
  );
}
