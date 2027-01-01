// The gold cup with the winner's name on it and, when there are photos to show, their face over the top.

import PlayerAvatar from "@/components/PlayerAvatar";
import css from "./winners-cup.module.css";

export default function WinnersCup({ winners }: { winners: { name: string; avatarUrl?: string }[] }) {
  const faces = winners.filter((w) => "avatarUrl" in w).slice(0, 4);
  const name = winners.length === 1 ? winners[0].name : "Shared";
  return (
    <div className={css.cup} data-faces={faces.length > 0 || undefined} aria-hidden>
      <div className={css.picture} />
      {faces.length > 0 && (
        <div className={css.faces} style={{ ["--face" as string]: `${faces.length > 3 ? 18 : faces.length > 1 ? 22 : 29}cqw` }}>
          {faces.map((w) => (
            <PlayerAvatar key={w.name} name={w.name} avatarUrl={w.avatarUrl} size={120} festiveHat="none" className={css.face} />
          ))}
        </div>
      )}
      <b className={css.name} style={{ fontSize: `${Math.min(27, 236 / Math.max(4, name.length)) / 3.9}cqw` }}>
        {name}
      </b>
    </div>
  );
}
