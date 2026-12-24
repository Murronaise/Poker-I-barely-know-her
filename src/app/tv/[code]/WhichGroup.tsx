import TvScreen from "./TvScreen";
import styles from "./tv-code.module.css";

/** For somebody who hosts more than one: whose game goes on it. */
export default function WhichGroup({ groups }: { groups: { name: string; href: string }[] }) {
  return (
    <TvScreen>
      <div className={styles.message}>
        <h1>Which group is this TV for?</h1>
        <nav aria-label="Your groups">
          {/* A whole new page: names and money must never carry over. */}
          {groups.map((g) => <a key={g.href} href={g.href} className={styles.pick}>{g.name}</a>)}
        </nav>
      </div>
    </TvScreen>
  );
}
