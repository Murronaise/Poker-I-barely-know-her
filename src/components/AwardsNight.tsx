import type { ReactNode } from "react";
import PlayerAvatar from "@/components/PlayerAvatar";
import { boardPicture } from "@/components/vault/boards";
import type { AwardSlug } from "@/lib/award-list";
import type { Award, AwardId } from "@/lib/awards";
import Link from "@/lib/groups/nav";
import { keepSigns } from "@/lib/money";
import { profileSlug } from "@/lib/registered-players";

/** Each award borrows the object of the leaderboard it's closest to. */
const BOARD: Record<AwardId, AwardSlug> = {
  "biggest-winner": "the-silverware",
  "season-champion": "the-league",
  "quarter-champion": "the-league",
  "luckiest-night": "the-jackpot",
  "most-improved": "the-hedge-fund",
  "iron-man": "the-grinder",
  "most-rebuys": "the-hourly",
  "comeback-kid": "the-lazarus",
  "felt-collector": "the-maniac",
};

/** A year's or a quarter's awards: what it's for, who got it and why. */
export default function AwardsNight({ heading, awards, avatarMap, share }: { heading: string; awards: Award[]; avatarMap: Record<string, string>; share: ReactNode }) {
  const faces = Object.fromEntries(Object.entries(avatarMap).map(([name, url]) => [name.toLowerCase(), url]));
  if (awards.length === 0) return null;
  return (
    <section id="awards" className="mt-8 scroll-mt-20">
      <div className="flex min-h-11 items-center justify-between gap-3">
        <h2 className="text-[22px] font-bold leading-tight">{heading}</h2>
        {share}
      </div>
      <ul>
        {awards.map((a) => (
          <li key={a.id}>
            <Link href={`/profile/${profileSlug(a.player)}`} aria-label={`${a.title}: ${a.player}, ${a.stat}, ${a.detail}`} className="flex gap-4 border-b border-white/[0.08] py-4 transition-colors hover:bg-white/[0.03]">
              {/* eslint-disable-next-line @next/next/no-img-element -- already the right size */}
              <img src={boardPicture(BOARD[a.id])} alt="" width={92} height={92} loading="lazy" className="-ml-2 shrink-0 self-start" />
              <span className="min-w-0 flex-1">
                <span className="flex items-center justify-between gap-2">
                  <span className="text-[15px] font-semibold text-[#E8C98F]">{a.title}</span>
                  <PlayerAvatar name={a.player} avatarUrl={faces[a.player.toLowerCase()]} size={40} festiveHat="none" className="-my-1 shrink-0 rounded-full" />
                </span>
                <span className="block text-[22px] font-bold leading-tight text-white [overflow-wrap:anywhere]">{a.player}</span>
                <span className={`block text-[19px] font-bold leading-snug ${a.stat.startsWith("+") ? "text-[#7DFF62]" : a.stat.startsWith("−") ? "text-[#FF6F61]" : "text-white"}`}>{a.stat}</span>
                <span className="block text-[15px] font-medium leading-snug text-[#C9C4B8]">{keepSigns(a.detail)}</span>
                <span className="mt-1.5 block text-pretty text-[15px] font-medium italic leading-snug text-[#FBF2E0]">&ldquo;{a.quip}&rdquo;</span>
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
