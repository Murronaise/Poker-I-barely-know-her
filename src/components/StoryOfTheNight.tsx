import { keepSigns } from "@/lib/money";
import { RefreshCw, Skull, TrendingUp, type LucideIcon } from "@/components/icons";
import PlayerAvatar from "@/components/PlayerAvatar";
import { formatMoneyPence } from "@/lib/money";
import { hasStory, type StoryOfTheNight } from "@/lib/story-of-night";
import { howManyTimes, playedFor } from "@/lib/story-words";

type Line = { player: string; icon: LucideIcon; tint: string; headline: string; detail: string };

/**
 * Up to three moments from the night: first out, most rebuys, biggest comeback
 * (src/lib/story-of-night.ts says how each is worked out). Nothing at all for a
 * night with none of them, such as an older one with no log.
 */
export default function StoryOfTheNightCard({
  story,
  avatarMap,
}: {
  story: StoryOfTheNight;
  avatarMap: Record<string, string | undefined>;
}) {
  if (!hasStory(story)) return null;

  const lines: Line[] = [];
  if (story.firstOut) {
    const { player, minutesIn } = story.firstOut;
    lines.push({
      player,
      icon: Skull,
      tint: "text-red-400",
      headline: `${player} was first out`,
      detail: minutesIn < 1 ? "Bust almost straight away" : `Bust after ${playedFor(minutesIn)}`,
    });
  }
  if (story.mostRebuys) {
    const { player, rebuys, totalPence } = story.mostRebuys;
    lines.push({
      player,
      icon: RefreshCw,
      tint: "text-yellow-400",
      headline: `${player} rebought the most`,
      detail: `${howManyTimes(rebuys)}, for ${formatMoneyPence(totalPence, { short: true })}`,
    });
  }
  if (story.biggestComeback) {
    const { player, lowPence, finalPence } = story.biggestComeback;
    lines.push({
      player,
      icon: TrendingUp,
      tint: "text-[#7DFF62]",
      headline: `${player} made the biggest comeback`,
      detail: `From ${formatMoneyPence(-lowPence, { short: true })} down to finishing ${formatMoneyPence(finalPence, { signed: true })}`,
    });
  }

  return (
    <section className="mt-6">
      <h2 className="text-[19px] font-bold leading-tight">Story of the night</h2>
      <ul className="mt-1">
        {lines.map((l) => (
          <li key={l.headline} className="flex min-h-[66px] items-center gap-3.5 border-b border-white/[0.08] py-2">
            <span className="relative shrink-0">
              <PlayerAvatar name={l.player} avatarUrl={avatarMap[l.player]} size={44} festiveHat="none" className="rounded-full" />
              <span className="absolute -bottom-1 -right-1.5 inline-flex h-6 w-6 items-center justify-center rounded-full bg-[#070909]">
                <l.icon size={13} className={l.tint} aria-hidden="true" />
              </span>
            </span>
            <span className="min-w-0">
              <span className="block text-[17px] font-bold leading-tight text-white">{l.headline}</span>
              <span className="block mt-0.5 text-[14.5px] font-medium leading-snug text-[#C9C4B8]">{keepSigns(l.detail)}</span>
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}
