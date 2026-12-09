import { SkeletonCard, SkeletonPage, SkeletonStatRow, SkeletonTable } from "@/components/Skeleton";

export default function Loading() {
  return (
    <SkeletonPage>
      <SkeletonCard lines={2} />
      <SkeletonStatRow />
      <SkeletonTable rows={5} cols={4} />
    </SkeletonPage>
  );
}
