import type { ReactNode } from "react";
import css from "./stage.module.css";

/** One of our objects on the lit stand. `src` is from public/vault/trophies/big-* or public/vault/boards/big. */
export default function TrophyStage({ src, tall = false, children }: { src: string; /** The whole case, for the top of a page. */ tall?: boolean; children?: ReactNode }) {
  return (
    <div className={css.box}>
      <div className={css.stage} data-tall={tall || undefined}>
        {/* eslint-disable-next-line @next/next/no-img-element -- drawn to its own size */}
        <img key={src} src={src} alt="" draggable={false} />
        {children}
      </div>
    </div>
  );
}
