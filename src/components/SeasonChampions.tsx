// The year's champion and each quarter's, or whoever's leading while it's still going.

import PlayerAvatar from "@/components/PlayerAvatar";
import { Brass } from "@/components/icons";
import { Heading, ROW, RowWords } from "@/components/vault/Row";
import Link from "@/lib/groups/nav";
import { formatMoney } from "@/lib/money";
import { profileSlug } from "@/lib/registered-players";
import type { SeasonChampionEntry } from "@/lib/seasons";

/** "Oct–Dec" in words. */
export const monthsInWords = (months: string) => months.replace(/[–-]/, " to ");

export default function SeasonChampions({ year, quarters, avatarMap }: { year: SeasonChampionEntry; quarters: SeasonChampionEntry[]; avatarMap: Record<string, string> }) {
  const seasons = [...(year.champion ? [year] : []), ...quarters];
  if (seasons.every((s) => !s.champion)) return null;
  return (
    <section aria-label="Season champions" className="mt-8">
      <Heading>Season champions</Heading>
      {seasons.map((s) => {
        const when = s.kind === "year" ? `All of ${s.label}` : s.months ? `${s.label.split(" ")[0]}, ${monthsInWords(s.months)}` : s.label;
        if (!s.champion) {
          return (
            <div key={s.id} className={ROW}>
              <span className="grid size-11 shrink-0 place-items-center"><Brass name="trophy" size={27} /></span>
              <RowWords title={when} detail="No champion" />
            </div>
          );
        }
        return (
          <Link key={s.id} href={`/profile/${profileSlug(s.champion.player)}`} className={ROW}>
            <PlayerAvatar name={s.champion.player} avatarUrl={avatarMap[s.champion.player]} size={44} festiveHat="none" className="shrink-0 rounded-full" />
            <RowWords title={s.champion.player} detail={<>{when}<span className="block">{s.finished ? "Champion" : "Leading"}, {s.champion.nights}&nbsp;nights</span></>} />
            <b className="shrink-0 text-[19px] font-bold text-[#7DFF62]">{formatMoney(s.champion.net, { signed: true })}</b>
          </Link>
        );
      })}
    </section>
  );
}
