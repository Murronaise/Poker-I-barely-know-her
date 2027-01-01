"use client";

// Consistent "Back to …" link for every sub-page.
//
// When the visitor got here from another page of the app, it says where that
// was ("Back to Leaderboards") and steps back through browser history, so the
// previous page keeps its scroll position. When the page was opened directly
// (shared link, home-screen launch) it falls back to the page's logical
// parent, given by `fallbackHref` / `fallbackLabel`.

import Link, { useRouter } from "@/lib/groups/nav";
import { ChevronLeft } from "@/components/icons";
import { labelForPath, usePreviousPath } from "@/lib/nav-history";
import { noteTap } from "@/lib/page-moves";

type Props = {
  /** Where to go when there is no in-app history (the page's parent). */
  fallbackHref: string;
  /** Label for the fallback, e.g. "Games" → "Back to Games". */
  fallbackLabel: string;
  className?: string;
  /**
   * Always go straight to `fallbackHref`, never step back through browser
   * history. For pages whose own filters add history entries, where "back"
   * would only undo the last filter tap instead of leaving the page.
   */
  direct?: boolean;
  /** Just the name on the narrowest phones, for a row it shares with buttons. */
  short?: boolean;
  /** Only the arrow, for a page with its name beside it. */
  arrow?: boolean;
};

export default function BackLink({ fallbackHref, fallbackLabel, className = "", direct = false, short = false, arrow = false }: Props) {
  const router = useRouter();
  const previous = usePreviousPath();
  const useHistory = !direct && previous !== null;

  const href = useHistory ? previous : fallbackHref;
  const label = useHistory ? labelForPath(previous) : fallbackLabel;

  return (
    <Link
      href={href}
      onClick={(e) => {
        if (!useHistory) return noteTap(href, "back");
        // Plain click: real history back (keeps scroll). Modified clicks
        // (new tab etc.) keep the normal link behaviour.
        if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
        e.preventDefault();
        router.back();
      }}
      className={`group inline-flex items-center gap-2 ${arrow ? "min-w-11 justify-center text-white" : "text-white/60"} text-base hover:text-[#7DFF62] font-semibold transition-colors w-fit min-h-11 py-2 -my-2 ${className}`}
    >
      <ChevronLeft
        size={18}
        aria-hidden="true"
        className="shrink-0 transition-transform group-hover:-translate-x-0.5"
      />
      <span className={arrow ? "sr-only" : "truncate"}>
        <span className={short ? "max-[374px]:sr-only" : undefined}>Back to </span>
        {label}
      </span>
    </Link>
  );
}
