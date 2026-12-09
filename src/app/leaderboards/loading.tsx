import { SkeletonList, SkeletonPage } from "@/components/Skeleton";

export default function Loading() {
  return (
    <SkeletonPage>
      <SkeletonList rows={6} />
    </SkeletonPage>
  );
}
