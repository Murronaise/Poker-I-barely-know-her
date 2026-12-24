import Link from "@/lib/groups/nav";
import TvScreen from "./TvScreen";
import styles from "./tv-code.module.css";

/** When there's no question to ask, and a way home. */
export default function TvMessage({ title }: { title: string }) {
  return (
    <TvScreen>
      <div className={styles.message}>
        <h1 role="alert">{title}</h1>
        <Link href="/" className={styles.quiet}>Go to Home</Link>
      </div>
    </TvScreen>
  );
}
