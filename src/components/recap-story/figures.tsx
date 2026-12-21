import type { AwardFigure } from "@/lib/awards";
import { formatCurrency } from "@/lib/format";
import styles from "./story.module.css";

// The small picture on each award: drawn from the award's own numbers, in the
// award's colour (--c, set by the slide).

const MAX_CHIPS = 6;
const MAX_PIPS = 12;
const signed = (n: number) => formatCurrency(n, true);
const tone = (n: number) => (n > 0 ? "#39FF14" : n < 0 ? "#FF6467" : "#C4CAD5");

function Bar({ share, color }: { share: number; color?: string }) {
  return (
    <div className={styles.bar}>
      <span style={{ width: `${Math.round(Math.min(1, Math.max(0, share)) * 100)}%`, background: color }} />
    </div>
  );
}

function Rebuys({ count }: { count: number }) {
  const shown = count > MAX_CHIPS ? MAX_CHIPS - 1 : count;
  return (
    <div className={styles.chips}>
      {Array.from({ length: shown }, (_, i) => (
        <svg key={i} viewBox="0 0 50 50" aria-hidden="true">
          <circle cx="25" cy="25" r="25" fill="var(--c)" />
          <circle cx="25" cy="25" r="21" fill="none" stroke="#fff" strokeWidth="7" strokeDasharray="11 11" />
          <circle cx="25" cy="25" r="13" fill="#0E1117" />
        </svg>
      ))}
      {count > shown && <b>+{count - shown}</b>}
    </div>
  );
}

function Count({ on, of }: { on: number; of: number }) {
  if (of > MAX_PIPS) return <Bar share={on / of} />;
  return (
    <div className={styles.pips} aria-hidden="true">
      {Array.from({ length: of }, (_, i) => (
        <i key={i} className={i < on ? styles.on : undefined} />
      ))}
    </div>
  );
}

function Climb({ low, final }: { low: number; final: number }) {
  const top = Math.max(final, 0);
  const y = (n: number) => Math.round(8 + ((top - n) / (top - low || 1)) * 60);
  const zero = y(0);
  return (
    <svg viewBox="0 0 327 76" className={styles.climb} aria-hidden="true">
      <path d={`M0 ${zero}H327`} stroke="#ffffff50" strokeDasharray="4 5" />
      <path d={`M8 ${y(low)}L319 ${y(final)}`} stroke="var(--c)" strokeWidth="5" strokeLinecap="round" />
      <circle cx="8" cy={y(low)} r="7" fill={tone(low)} />
      <circle cx="319" cy={y(final)} r="7" fill={tone(final)} />
      <text x="4" y={zero < 24 ? zero + 18 : zero - 7} fill="#C4CAD5" fontSize="13">
        Break even
      </text>
    </svg>
  );
}

function Lead({ net, runnerUp }: { net: number; runnerUp: { player: string; net: number } | null }) {
  if (!runnerUp) return <Bar share={1} />;
  const gap = net - runnerUp.net;
  return (
    <div className={styles.flow}>
      <p>{gap < 0.005 ? `Level with ${runnerUp.player}` : `${formatCurrency(gap)} ahead of ${runnerUp.player}`}</p>
      <Bar share={1} />
      <Bar share={runnerUp.net / net} color="#C4CAD5" />
    </div>
  );
}

export default function Figure({ figure }: { figure: AwardFigure }) {
  switch (figure.kind) {
    case "rebuys":
      return <Rebuys count={figure.count} />;
    case "count":
      return <Count on={figure.on} of={figure.of} />;
    case "climb":
      return <Climb low={figure.low} final={figure.final} />;
    case "lead":
      return <Lead net={figure.net} runnerUp={figure.runnerUp} />;
    case "night": {
      const max = Math.max(figure.buyIn, figure.cashOut) || 1;
      return (
        <div className={styles.flow}>
          <p>
            <span>In {formatCurrency(figure.buyIn)}</span>
            <span>Out {formatCurrency(figure.cashOut)}</span>
          </p>
          <Bar share={figure.buyIn / max} color="#fff" />
          <Bar share={figure.cashOut / max} />
        </div>
      );
    }
    case "halves": {
      const { first, second } = figure;
      const max = Math.max(Math.abs(first), Math.abs(second)) || 1;
      return (
        <div className={styles.flow}>
          <p>
            <span style={{ color: tone(first) }}>First half {signed(first)}</span>
            <span style={{ color: tone(second) }}>Second {signed(second)}</span>
          </p>
          <Bar share={Math.abs(first) / max} color={tone(first)} />
          <Bar share={Math.abs(second) / max} color={tone(second)} />
        </div>
      );
    }
  }
}
