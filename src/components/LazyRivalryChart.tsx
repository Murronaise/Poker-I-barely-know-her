"use client";

// Loads the Recharts-based head-to-head chart on demand (see LazyLifetimeProfitChart).
import dynamic from "next/dynamic";
import { Skeleton } from "@/components/Skeleton";

const RivalryChart = dynamic(() => import("@/components/RivalryChart"), {
  ssr: false,
  loading: () => <Skeleton className="w-full h-full rounded-xl" />,
});

export default RivalryChart;
