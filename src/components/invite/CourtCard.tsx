import { suitSymbol, type Suit } from "@/lib/poker-hand";
import { photoSrc, type Photos } from "@/components/recap-story/slides";
import styles from "./invite.module.css";

const SUITS: Suit[] = ["h", "d", "c", "s"];
/** The longest name that fits on the band. */
const BAND_LETTERS = 12;

/** Which card a player is: their initial, and a suit that's always the same for them. */
function cardFor(name: string) {
  const sum = [...name.toLowerCase()].reduce((t, ch) => t + ch.charCodeAt(0), 0);
  return { rank: name.charAt(0).toUpperCase(), suit: SUITS[sum % SUITS.length] };
}

/** A player as a court card: their photo both ways up, with their name across it. */
export default function CourtCard({ name, photos }: { name: string; photos: Photos }) {
  const { rank, suit } = cardFor(name);
  const src = photoSrc(photos, name, 640);
  const onBand = name.length > BAND_LETTERS ? name.split(/[ _-]/)[0].slice(0, BAND_LETTERS) : name;
  const corner = (
    <>
      {rank}
      <i>{suitSymbol(suit)}</i>
    </>
  );
  const half = src ? (
    // eslint-disable-next-line @next/next/no-img-element -- already the optimised URL
    <img src={src} alt="" draggable={false} />
  ) : (
    <b>{rank}</b>
  );
  return (
    <div className={`${styles.face} ${suit === "h" || suit === "d" ? styles.red : ""}`}>
      <span className={styles.corner}>{corner}</span>
      <span className={`${styles.corner} ${styles.cornerEnd}`}>{corner}</span>
      <div className={styles.court}>
        <div className={styles.half}>{half}</div>
        <div className={`${styles.half} ${styles.halfEnd}`}>{half}</div>
        <span className={styles.band} style={{ fontSize: `calc(var(--w) * ${Math.min(0.082, 0.66 / onBand.length)})` }}>
          {onBand}
        </span>
      </div>
    </div>
  );
}
