"use client";

import { useCallback, useEffect, useRef, type ReactNode } from "react";

/**
 * A horizontally-scrolling row (pills, tabs) with the same edge fade that
 * LifetimeProfitChart uses. The fade shows only while there is more to scroll
 * to: it hides once the row reaches its end, and it never shows when the row
 * fits on screen (so a wrapping desktop row gets no fade).
 */
export default function EdgeFadeRow({
  className,
  children,
}: {
  className: string;
  children: ReactNode;
}) {
  const scrollerRef = useRef<HTMLDivElement>(null);
  const fadeRef = useRef<HTMLDivElement>(null);

  // Writes the fade's opacity straight to the DOM rather than through state,
  // so scrolling never re-renders the page's tabs.
  const update = useCallback(() => {
    const el = scrollerRef.current;
    const fade = fadeRef.current;
    if (!el || !fade) return;
    const overflowing = el.scrollWidth > el.clientWidth + 4;
    const scrolledToEnd = el.scrollLeft + el.clientWidth >= el.scrollWidth - 4;
    fade.style.opacity = overflowing && !scrolledToEnd ? "1" : "0";
  }, []);

  useEffect(() => {
    update();
    window.addEventListener("resize", update);
    return () => window.removeEventListener("resize", update);
  }, [update]);

  return (
    <div className="relative">
      <div ref={scrollerRef} onScroll={update} className={className}>
        {children}
      </div>
      <div
        ref={fadeRef}
        aria-hidden
        style={{ opacity: 0 }}
        className="pointer-events-none absolute inset-y-0 right-0 w-12 bg-gradient-to-l from-[#0E1117] via-[#0E1117]/70 to-transparent transition-opacity duration-300"
      />
    </div>
  );
}
