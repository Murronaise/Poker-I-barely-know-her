// Shared trophy-case pieces for the Leaderboards page: the gold/silver/bronze
// palette and a small embossed rank coin. Purely visual — no data logic.

export type MedalTone = { fill: string; rim: string; glow: string; text: string };

export const MEDALS: Record<1 | 2 | 3, MedalTone> = {
  1: { fill: "#FACC15", rim: "#FDE68A", glow: "rgba(250,204,21,0.55)", text: "#1a1405" },
  2: { fill: "#CBD5E1", rim: "#F1F5F9", glow: "rgba(203,213,225,0.45)", text: "#111827" },
  3: { fill: "#D9822B", rim: "#F5B971", glow: "rgba(217,130,43,0.5)", text: "#1c0f04" },
};

export function medalFor(rank: number): MedalTone | null {
  return rank === 1 || rank === 2 || rank === 3 ? MEDALS[rank] : null;
}

/**
 * A rank coin: embossed gold/silver/bronze for the top three, a dark engraved
 * disc for everyone else. Decorative — callers carry the rank in their
 * own accessible label.
 */
export default function RankMedal({ rank, size = 22 }: { rank: number; size?: number }) {
  const m = medalFor(rank);
  const fontSize = Math.round(size * (rank >= 10 ? 0.4 : 0.48));
  if (!m) {
    return (
      <span
        aria-hidden="true"
        className="inline-flex items-center justify-center shrink-0 rounded-full border border-white/15 bg-black/40 font-black tabular-nums text-white/55 shadow-[inset_0_1px_0_rgba(255,255,255,0.08)]"
        style={{ width: size, height: size, fontSize }}
      >
        {rank}
      </span>
    );
  }
  return (
    <span
      aria-hidden="true"
      className="inline-flex items-center justify-center shrink-0 rounded-full font-black tabular-nums"
      style={{
        width: size,
        height: size,
        fontSize,
        color: m.text,
        background: `radial-gradient(circle at 32% 28%, ${m.rim} 0%, ${m.fill} 45%, ${m.fill} 70%, rgba(0,0,0,0.35) 120%)`,
        boxShadow: `0 0 10px ${m.glow}, inset 0 0 0 1.5px ${m.rim}, inset 0 -2px 3px rgba(0,0,0,0.3)`,
      }}
    >
      {rank}
    </span>
  );
}
