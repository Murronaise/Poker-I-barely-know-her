import { SkeletonCard, SkeletonPage, SkeletonStatRow } from "@/components/Skeleton";

export default function Loading() {
  return (
    <SkeletonPage>
      <SkeletonStatRow />
      <SkeletonCard className="h-[320px]" lines={5} />
    </SkeletonPage>
  );
}
