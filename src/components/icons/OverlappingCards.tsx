import { forwardRef, useId } from "react";
import type { LucideProps } from "lucide-react";

/**
 * Two fanned playing-card outlines. Lucide has no "cards" icon; this fills
 * in as a drop-in LucideIcon (same prop surface) for StatTile's Sessions
 * tile. Kept to two plain rounded rects — no pips or corner indices — so it
 * still reads clearly at StatTile's 20%-opacity, 80px corner treatment.
 *
 * The back card is masked where the front card covers it (not just drawn
 * underneath) — two unfilled, overlapping, rotated outlines with no masking
 * just cross each other with no sense of which is "in front", reading as one
 * ambiguous blob rather than two stacked cards.
 */
const OverlappingCards = forwardRef<SVGSVGElement, Omit<LucideProps, "ref">>(
  ({ color = "currentColor", size = 24, strokeWidth = 2, className, ...rest }, ref) => {
    // Strip colons from React's default useId format — some SVG renderers
    // mishandle them in an id used by a `mask="url(#...)"` reference.
    const maskId = `overlapping-cards-mask-${useId().replace(/:/g, "")}`;
    return (
      <svg
        ref={ref}
        xmlns="http://www.w3.org/2000/svg"
        width={size}
        height={size}
        viewBox="0 0 24 24"
        fill="none"
        stroke={color}
        strokeWidth={strokeWidth}
        strokeLinecap="round"
        strokeLinejoin="round"
        className={className}
        {...rest}
      >
        <defs>
          <mask id={maskId}>
            <rect x="0" y="0" width="24" height="24" fill="white" />
            <g transform="translate(15.6 11) rotate(16)">
              <rect x="-4.8" y="-6.8" width="9.6" height="13.6" rx="2" fill="black" />
            </g>
          </mask>
        </defs>
        <g mask={`url(#${maskId})`}>
          <g transform="translate(8.2 13.5) rotate(-18)">
            <rect x="-4.8" y="-6.8" width="9.6" height="13.6" rx="2.2" />
          </g>
        </g>
        <g transform="translate(15.6 11) rotate(16)">
          <rect x="-4.8" y="-6.8" width="9.6" height="13.6" rx="2.2" />
        </g>
      </svg>
    );
  },
);
OverlappingCards.displayName = "OverlappingCards";

export default OverlappingCards;
