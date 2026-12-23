// One of the TV's five cards, always a spade. Sized by the row it's in (.slots).

import { drawnRank } from "@/lib/tv-code";
import styles from "./tv-cast.module.css";

export default function TvCard({ rank }: { rank: string }) {
  return (
    <span className={styles.card} aria-hidden="true">
      {drawnRank(rank)}
      <svg viewBox="0 0 100 110">
        <path d="M50 4C36 26 8 40 8 64c0 14 10 24 23 24 6 0 11-2 15-6-1 11-6 19-14 25h36c-8-6-13-14-14-25 4 4 9 6 15 6 13 0 23-10 23-24C92 40 64 26 50 4z" />
      </svg>
    </span>
  );
}
