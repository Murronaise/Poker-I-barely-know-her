"use client";

import Link from "@/lib/groups/nav";
import { CARD_BACK } from "./card-back";
import InviteScreen from "./InviteScreen";
import styles from "./invite.module.css";

/** For a link that won't work, or a phone that doesn't need one. */
export default function InviteMessage({ title, text, logIn = false }: { title: string; text: string; logIn?: boolean }) {
  return (
    <InviteScreen
      label={title}
      className={styles.spent}
      card={
        <div className={styles.table} aria-hidden="true">
          <div className={styles.seat}>
            {/* eslint-disable-next-line @next/next/no-img-element -- a drawing, not a photo */}
            <img className={styles.back} src={CARD_BACK} alt="" />
          </div>
        </div>
      }
    >
      <h1>{title}</h1>
      <p>{text}</p>
      <Link href="/" className={styles.button}>Go to Home</Link>
      {logIn && (
        <p className={styles.small}>
          Got a password? <Link href="/login">Log in</Link>
        </p>
      )}
    </InviteScreen>
  );
}
