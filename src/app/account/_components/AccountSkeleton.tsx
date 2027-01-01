import { Skeleton } from "@/components/Skeleton";

/** Me, while it finds out who you are. */
export function AccountSkeleton() {
  return (
    <main className="flex-1 bg-[#070909] text-white">
      <div className="mx-auto w-full max-w-[520px] px-5 pb-10 pt-3 [contain:paint]" role="status" aria-label="Loading your account">
        <h1 className="text-[26px] font-bold leading-tight">Me</h1>
        <Skeleton className="mx-auto mt-10 aspect-[330/204] w-[85%] rounded-[13px]" />
        {[0, 1, 2, 3].map((i) => <Skeleton key={i} className="mt-6 h-11" />)}
      </div>
    </main>
  );
}
