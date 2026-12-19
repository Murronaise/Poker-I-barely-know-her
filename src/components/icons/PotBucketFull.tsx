import { forwardRef } from "react";
import type { LucideProps } from "lucide-react";

/**
 * An overflowing bucket of coins — PotBucket's sibling for "the biggest pot",
 * not just "the pot". Wider rim and three rows of coins piled higher, so it
 * reads as fuller at a glance without needing a caption. Drop-in LucideIcon
 * replacement for StatTile's Biggest Pot tiles (previously Crown, which read
 * as "winner" rather than "pot").
 */
const PotBucketFull = forwardRef<SVGSVGElement, Omit<LucideProps, "ref">>(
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
      <path d="M4.8 8 L6.6 19.4 C6.6 20.4 9 21 12 21 C15 21 17.4 20.4 17.4 19.4 L19.2 8" />
      <ellipse cx="12" cy="8" rx="7.2" ry="1.7" />
      <ellipse cx="8.2" cy="5.6" rx="2.1" ry="1.05" />
      <path d="M6.7 5.8 q1.5 0.8 3 0" />
      <ellipse cx="12" cy="4.1" rx="2.3" ry="1.15" />
      <path d="M10.3 4.3 q1.7 0.9 3.4 0" />
      <ellipse cx="15.8" cy="5.6" rx="2.1" ry="1.05" />
      <path d="M14.3 5.8 q1.5 0.8 3 0" />
      <ellipse cx="9.6" cy="6.9" rx="2" ry="1" />
      <ellipse cx="14.4" cy="6.9" rx="2" ry="1" />
    </svg>
  ),
);
PotBucketFull.displayName = "PotBucketFull";

export default PotBucketFull;
