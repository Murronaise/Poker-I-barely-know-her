// The account page's loading skeleton — split out of page.tsx (pure
// relocation, no behavior change). Pure presentational, no props: it has no
// data to show yet.

import { Skeleton } from "@/components/Skeleton";
import { FoilEdge } from "./cardChrome";

export function AccountSkeleton() {
  // Shimmer blocks are contained so their running animation can't make
  // other backdrop-blur cards repaint.
  return (
    <main className="flex-1 flex flex-col bg-[radial-gradient(circle_at_top,_rgba(57,255,20,0.06)_0%,_rgba(14,17,23,1)_60%)] text-[#FAFAFA] px-4 md:px-6 xl:px-12 py-5">
      <Skeleton className="h-5 w-40 rounded mb-6" />
      <div className="max-w-3xl [contain:paint]">
        <div className="flex items-center gap-4 mb-7">
          <div className="w-12 h-12 md:w-14 md:h-14 rounded-2xl border border-[#39FF14]/20 bg-[#39FF14]/5" />
          <div className="flex-1">
            <Skeleton className="h-8 w-24 rounded mb-2" />
            <Skeleton className="h-4 w-64 max-w-full rounded" />
          </div>
        </div>
        {/* Member card */}
        <div className="relative mb-6 rounded-2xl border border-[#39FF14]/20 bg-white/5 flex items-stretch overflow-hidden">
          <FoilEdge />
          <div className="flex-1 flex items-center gap-4 p-4 md:p-5">
            <Skeleton className="w-16 h-16 rounded-full shrink-0" />
            <div className="flex-1 min-w-0">
              <Skeleton className="h-4 w-20 rounded-full mb-2" />
              <Skeleton className="h-6 w-40 max-w-full rounded mb-2" />
              <Skeleton className="h-4 w-32 max-w-full rounded" />
            </div>
          </div>
          <div className="w-20 sm:w-24 border-l border-dashed border-white/15 bg-black/20 flex items-center justify-center">
            <Skeleton className="h-8 w-10 rounded" />
          </div>
        </div>
        <div className="flex flex-col gap-4 mb-8">
          <Skeleton className="h-[286px] rounded-2xl" />
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <Skeleton className="h-40 rounded-2xl" />
            <Skeleton className="h-40 rounded-2xl" />
          </div>
        </div>
        <div className="flex items-center gap-3 mb-4">
          <Skeleton className="h-3 w-20 rounded" />
          <span className="flex-1 h-px bg-gradient-to-r from-[#39FF14]/30 via-white/10 to-transparent" />
        </div>
        {[0, 1].map((i) => (
          <div key={i} className="mb-4 rounded-2xl bg-white/5 border border-white/10 p-4 flex items-center gap-3">
            <Skeleton className="w-8 h-8 rounded-lg shrink-0" />
            <div className="flex-1">
              <Skeleton className="h-4 w-40 max-w-full rounded mb-1.5" />
              <Skeleton className="h-3 w-52 max-w-full rounded" />
            </div>
          </div>
        ))}
      </div>
    </main>
  );
}
