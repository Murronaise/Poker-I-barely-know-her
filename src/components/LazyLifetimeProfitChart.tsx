"use client";

// Loads the Recharts-based lifetime profit chart only when it is needed, so the
// chart library stays out of the first download. The placeholder fills the same
// box the chart does (the chart sizes itself to its parent), so nothing jumps.
import dynamic from "next/dynamic";
import { Skeleton } from "@/components/Skeleton";

const LifetimeProfitChart = dynamic(() => import("@/components/LifetimeProfitChart"), {
  ssr: false,
  loading: () => <Skeleton className="w-full h-full min-h-[240px] rounded-xl" />,
});

export default LifetimeProfitChart;
