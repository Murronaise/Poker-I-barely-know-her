import { symbolHere } from "@/lib/groups/settings";
import { forwardRef } from "react";
import type { LucideProps } from "@/components/icons";

/**
 * A bucket overflowing with coins and a £ on its side. Lucide's Coins icon
 * read too generic for "the pot" (Toby: it reads as "1s" at low opacity);
 * this is a drop-in LucideIcon replacement for StatTile's Total Pot /
 * Lifetime Pot tiles. Design approved by Toby (option G, plus the £).
 */
const PotBucket = forwardRef<SVGSVGElement, Omit<LucideProps, "ref">>(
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
      <path d="M5.5 8.5 L7 19.2 C7 20.3 9.2 21 12 21 C14.8 21 17 20.3 17 19.2 L18.5 8.5" />
      <ellipse cx="12" cy="8.5" rx="6.5" ry="1.6" />
      <ellipse cx="9" cy="6.5" rx="2.1" ry="1.05" />
      <path d="M7.5 6.7 q1.5 0.8 3 0" />
      <ellipse cx="12.3" cy="5.3" rx="2.3" ry="1.15" />
      <path d="M10.6 5.5 q1.7 0.9 3.4 0" />
      <ellipse cx="15.2" cy="6.7" rx="2" ry="1" />
      <path d="M13.8 6.9 q1.4 0.75 2.8 0" />
      <text
        x="12"
        y="15.8"
        textAnchor="middle"
        fontSize="6.5"
        fontWeight="700"
        fill={color}
        stroke="none"
        fontFamily="sans-serif"
      >
        {symbolHere()}
      </text>
    </svg>
  ),
);
PotBucket.displayName = "PotBucket";

export default PotBucket;
