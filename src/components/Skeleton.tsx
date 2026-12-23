import type { CSSProperties } from "react";

function cx(...parts: Array<string | false | undefined>) {
  return parts.filter(Boolean).join(" ");
}

/** Base shimmer block. Static (no animation) under prefers-reduced-motion. */
export function Skeleton({
  className,
  style,
}: {
  className?: string;
  style?: CSSProperties;
}) {
  return (
    <div
      aria-hidden="true"
      style={style}
      className={cx(
        "rounded-lg bg-[linear-gradient(90deg,rgba(255,255,255,0.05)_0%,rgba(255,255,255,0.10)_50%,rgba(255,255,255,0.05)_100%)] bg-[length:200%_100%]",
        "animate-[shimmer_1.8s_linear_infinite] motion-reduce:animate-none",
        className,
      )}
    />
  );
}

const CARD = "bg-white/5 backdrop-blur-xl border border-white/10 rounded-2xl";

/** Glass card with a title line and a few content lines. */
export function SkeletonCard({
  className,
  lines = 3,
}: {
  className?: string;
  lines?: number;
}) {
  return (
    <div className={cx(CARD, "p-5", className)}>
      <Skeleton className="h-4 w-32 mb-5" />
      <div className="space-y-3">
        {Array.from({ length: lines }).map((_, i) => (
          <Skeleton key={i} className={cx("h-4", i === lines - 1 ? "w-2/3" : "w-full")} />
        ))}
      </div>
    </div>
  );
}

/** Row of stat tiles (icon + label + value). */
export function SkeletonStatRow({
  count = 4,
  className,
}: {
  count?: number;
  className?: string;
}) {
  return (
    <div className={cx("grid grid-cols-2 md:grid-cols-4 gap-3", className)}>
      {Array.from({ length: count }).map((_, i) => (
        <div key={i} className={cx(CARD, "p-4 flex items-center gap-3")}>
          <Skeleton className="w-10 h-10 rounded-xl shrink-0" />
          <div className="flex-1 min-w-0">
            <Skeleton className="h-3 w-16 mb-2" />
            <Skeleton className="h-5 w-12" />
          </div>
        </div>
      ))}
    </div>
  );
}

/** Stack of list rows (avatar + two lines + trailing value). */
export function SkeletonList({
  rows = 4,
  rowClassName,
  className,
}: {
  rows?: number;
  rowClassName?: string;
  className?: string;
}) {
  return (
    <div className={cx("grid gap-3", className)}>
      {Array.from({ length: rows }).map((_, i) => (
        <div
          key={i}
          className={cx(
            "rounded-2xl p-4 border border-white/5 bg-black/20 h-[92px] flex items-center gap-4",
            rowClassName,
          )}
        >
          <Skeleton className="w-11 h-11 rounded-full shrink-0" />
          <div className="flex-1 min-w-0 space-y-2">
            <Skeleton className="h-4 w-1/2" />
            <Skeleton className="h-3 w-1/3" />
          </div>
          <Skeleton className="h-6 w-14 shrink-0" />
        </div>
      ))}
    </div>
  );
}

/** Table with a header row and body rows. */
export function SkeletonTable({
  rows = 6,
  cols = 4,
  className,
}: {
  rows?: number;
  cols?: number;
  className?: string;
}) {
  return (
    <div className={cx(CARD, "overflow-hidden", className)}>
      <div className="flex gap-4 px-4 py-3 border-b border-white/10">
        {Array.from({ length: cols }).map((_, i) => (
          <Skeleton key={i} className="h-3 flex-1" />
        ))}
      </div>
      {Array.from({ length: rows }).map((_, r) => (
        <div key={r} className="flex gap-4 px-4 py-3.5 border-b border-white/5 last:border-0">
          {Array.from({ length: cols }).map((_, c) => (
            <Skeleton key={c} className="h-4 flex-1" />
          ))}
        </div>
      ))}
    </div>
  );
}

/**
 * Full-page wrapper used by route-level loading.tsx files.
 *
 * On phones it's never shorter than the screen. If it were, the browser would pull the last page's
 * scroll up to just below the top, Next would think it was already there, and the real page would
 * then open partway down, where the last one was.
 */
export function SkeletonPage({
  children,
  label = "Loading",
}: {
  children: React.ReactNode;
  label?: string;
}) {
  return (
    <div
      role="status"
      aria-busy="true"
      aria-label={label}
      className="flex-1 flex flex-col max-md:min-h-dvh px-4 md:px-6 xl:px-12 py-5 gap-5"
    >
      <Skeleton className="h-7 w-48" />
      {children}
    </div>
  );
}
