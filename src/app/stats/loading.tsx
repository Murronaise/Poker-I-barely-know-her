import { SkeletonCard, SkeletonPage, SkeletonStatRow, SkeletonTable } from "@/components/Skeleton";

export default function Loading() {
  return (
    <SkeletonPage>
      <SkeletonStatRow />
      <SkeletonCard className="h-[240px]" lines={4} />
      <SkeletonTable rows={5} cols={4} />
    </SkeletonPage>
  );
}
