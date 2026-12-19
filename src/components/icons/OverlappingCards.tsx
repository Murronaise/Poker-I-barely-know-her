import { forwardRef } from "react";
import type { LucideProps } from "lucide-react";

/**
 * Two fanned playing-card outlines. Lucide has no "cards" icon; this fills
 * in as a drop-in LucideIcon (same prop surface) for StatTile's Sessions
 * tile. Kept to two plain rounded rects — no pips or corner indices — so it
 * still reads clearly at StatTile's 20%-opacity, 80px corner treatment.
 */
const OverlappingCards = forwardRef<SVGSVGElement, Omit<LucideProps, "ref">>(
  ({ color = "currentColor", size = 24, strokeWidth = 2, className, ...rest }, ref) => (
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
      <g transform="translate(9.5 12) rotate(-12)">
        <rect x="-5.5" y="-7.5" width="11" height="15" rx="2.2" />
      </g>
      <g transform="translate(14.5 12) rotate(10)">
        <rect x="-5.5" y="-7.5" width="11" height="15" rx="2.2" />
      </g>
    </svg>
  ),
);
OverlappingCards.displayName = "OverlappingCards";

export default OverlappingCards;
