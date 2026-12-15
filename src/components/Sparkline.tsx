import { sparklineMode } from "@/lib/sparkline";

type SparklineProps = {
  data: number[];
  width?: number;
  height?: number;
  positive?: boolean;
  className?: string;
};

export default function Sparkline({
  data,
  width = 96,
  height = 28,
  positive = true,
  className = "",
}: SparklineProps) {
  const mode = sparklineMode(data);
  if (mode === "none") return null;

  const stroke = positive ? "#39FF14" : "#ef4444";

  // One point has no direction to show: draw a single mark at the latest end.
  if (mode === "dot") {
    return (
      <svg
        width={width}
        height={height}
        viewBox={`0 0 ${width} ${height}`}
        className={`overflow-visible ${className}`}
        aria-hidden
      >
        <circle cx={width - 3} cy={height / 2} r={2.5} fill={stroke} />
      </svg>
    );
  }

  const min = Math.min(...data);
  const max = Math.max(...data);
  const range = max - min || 1;

  const stepX = width / (data.length - 1);
  const points = data
    .map((v, i) => `${i * stepX},${height - ((v - min) / range) * (height - 4) - 2}`)
    .join(" ");

  // Two points: a plain line. No filled area, which is what made the old
  // two-point drawing look like a solid wedge.
  if (mode === "line") {
    return (
      <svg
        width={width}
        height={height}
        viewBox={`0 0 ${width} ${height}`}
        className={`overflow-visible ${className}`}
        aria-hidden
      >
        <polyline
          points={points}
          fill="none"
          stroke={stroke}
          strokeWidth={1.6}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    );
  }

  // Three or more points: the full line with its filled area.
  const gradientId = `spark-${positive ? "up" : "down"}-${data.length}`;

  return (
    <svg
      width={width}
      height={height}
      viewBox={`0 0 ${width} ${height}`}
      className={`overflow-visible ${className}`}
      aria-hidden
    >
      <defs>
        <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={stroke} stopOpacity={0.4} />
          <stop offset="100%" stopColor={stroke} stopOpacity={0} />
        </linearGradient>
      </defs>
      <polygon
        points={`0,${height} ${points} ${width},${height}`}
        fill={`url(#${gradientId})`}
      />
      <polyline
        points={points}
        fill="none"
        stroke={stroke}
        strokeWidth={1.6}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}
