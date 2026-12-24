import { cache } from "react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { wonWords } from "@/lib/winner-words";
import { ChevronRight, Clock, Layers, MapPin } from "lucide-react";
import Link from "@/lib/groups/nav";
import BackLink from "@/components/BackLink";
import PointsPlacings from "@/components/PointsPlacings";
import { formatDuration, formatGameDate } from "@/lib/format";
import { chipCount, placings } from "@/lib/points-night";
import { fetchPointsNight } from "@/lib/points-nights-db";
import { GROUP_ONE } from "@/lib/groups/service";
import { getSharedData } from "@/lib/shared-data";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import DeletePointsNight from "./DeletePointsNight";

// Straight from the database, so it's there the moment it's saved. The link preview and the page share one read.
const loadNight = cache(async (id: string) => fetchPointsNight(await createSupabaseServerClient(), id));

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const night = await loadNight((await params).id).catch(() => null);
  if (!night) return { title: "Points night" };
  const top = placings(night.players, night.startingChips).filter((r) => r.place === 1).map((r) => r.name);
  const title = `${formatGameDate(new Date(night.playedAt), { weekday: true })}: ${wonWords(top)}`;
  return {
    title: "Points night",
    openGraph: { title, description: `A points night with ${night.players.length} players.`, type: "website", siteName: "Poker Tracker" },
  };
}

export default async function PointsNightPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const [night, { avatarMap }] = await Promise.all([loadNight(id), getSharedData(GROUP_ONE)]);
  if (!night) notFound();
  const rows = placings(night.players, night.startingChips);
  const top = rows.filter((r) => r.place === 1).map((r) => r.name);
  const lasted = `${Math.floor(night.minutes / 60)}h ${String(night.minutes % 60).padStart(2, "0")}m`;
  return (
    <main className="flex-1 bg-[radial-gradient(ellipse_at_50%_0,rgba(167,139,250,0.18),transparent_55%)] px-4 py-5 text-[#FAFAFA] md:min-h-0 md:overflow-y-auto md:px-6">
      <div className="mx-auto w-full max-w-xl">
        <BackLink fallbackHref="/games" fallbackLabel="Games" className="mb-4" />
        <p className="text-sm font-bold text-[#c4b5fd]">Points night, {formatGameDate(new Date(night.playedAt))}</p>
        <h1 className="mt-1 text-balance text-3xl font-black leading-tight tracking-tight md:text-4xl">
          {wonWords(top)}
        </h1>
        <ul className="mb-4 mt-3 flex flex-wrap gap-x-4 gap-y-1.5 text-sm text-white/75">
          <li className="inline-flex items-center gap-1.5">
            <Layers size={15} className="text-[#c4b5fd]" aria-hidden /> {chipCount(night.startingChips)} chips each
          </li>
          {night.minutes > 0 && (
            <li className="inline-flex items-center gap-1.5">
              <Clock size={15} className="text-[#c4b5fd]" aria-hidden /> {formatDuration(lasted)}
            </li>
          )}
          {night.location && (
            <li className="inline-flex items-center gap-1.5">
              <MapPin size={15} className="text-[#c4b5fd]" aria-hidden /> {night.location}
            </li>
          )}
        </ul>
        <PointsPlacings rows={rows} faces={avatarMap} />
        <Link
          href="/leaderboards?category=the-league"
          className="mt-4 flex min-h-14 items-center justify-between gap-3 rounded-2xl border border-white/10 bg-white/5 px-4 text-base font-bold transition-colors hover:border-[#a78bfa]/60"
        >
          Top of the League
          <ChevronRight size={20} className="text-[#c4b5fd]" aria-hidden />
        </Link>
        <p className="mt-2.5 text-sm text-white/65">No money changed hands, so The Rich List doesn&apos;t count this one.</p>
        <DeletePointsNight id={night.id} />
      </div>
    </main>
  );
}
