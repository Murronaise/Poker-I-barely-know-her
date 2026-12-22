import type { ReactNode } from "react";
import { Skull, RefreshCw, TrendingUp, Sparkles } from "lucide-react";
import { formatMoneyPence } from "@/lib/money";
import { hasStory, type StoryOfTheNight } from "@/lib/story-of-night";

/**
 * Backlog item F9 (2nd sub-pick): up to three "story of the night" lines on
 * the game history page — first out, most rebuys, biggest comeback (see
 * src/lib/story-of-night.ts for exactly how each is derived and why).
 *
 * Renders nothing at all when none of the three lines apply — an older game
 * with no event log, a game whose log exists but has no bust/no rebuy/no
 * comeback clearing the threshold, or (today, in production) ANY game at
 * all, because B10's `game_events` migration isn't applied yet. That last
 * case is expected, not a bug — see docs/handoff/CURRENT.md.
 */
export default function StoryOfTheNightCard({ story }: { story: StoryOfTheNight }) {
  if (!hasStory(story)) return null;

  const lines: { icon: ReactNode; text: ReactNode }[] = [];

  if (story.firstOut) {
    const { player, minutesIn } = story.firstOut;
    lines.push({
      icon: <Skull className="text-red-400" size={16} aria-hidden="true" />,
      text: (
        <>
          <b className="font-black text-white">{player}</b> was first out — busted {minutesIn} minute{minutesIn === 1 ? "" : "s"} in.
        </>
      ),
    });
  }

  if (story.mostRebuys) {
    const { player, rebuys, totalPence } = story.mostRebuys;
    lines.push({
      icon: <RefreshCw className="text-yellow-400" size={16} aria-hidden="true" />,
      text: (
        <>
          <b className="font-black text-white">{player}</b> rebought the most — {rebuys} time{rebuys === 1 ? "" : "s"},{" "}
          {formatMoneyPence(totalPence)} total.
        </>
      ),
    });
  }

  if (story.biggestComeback) {
    const { player, lowPence, finalPence, minutesIn } = story.biggestComeback;
    lines.push({
      icon: <TrendingUp className="text-[#39FF14]" size={16} aria-hidden="true" />,
      text: (
        <>
          <b className="font-black text-white">{player}</b> was down {formatMoneyPence(-lowPence)}
          {minutesIn !== null ? ` ${minutesIn} min in` : ""}, finished{" "}
          <span className="whitespace-nowrap font-black text-[#39FF14]">{formatMoneyPence(finalPence, { signed: true })}</span> — biggest
          comeback of the night.
        </>
      ),
    });
  }

  return (
    <div className="bg-white/5 backdrop-blur-xl border border-white/10 rounded-2xl p-4 md:p-5 mb-4">
      <div className="flex items-center gap-2 mb-1">
        <Sparkles className="text-[#39FF14]" size={16} aria-hidden="true" />
        <h2 className="text-sm md:text-base font-black tracking-widest uppercase text-white/70">Story of the night</h2>
      </div>
      <div className="flex flex-col divide-y divide-white/5">
        {lines.map((l, i) => (
          <div key={i} className="flex items-start gap-3 py-2.5 first:pt-1.5 last:pb-0">
            <span className="mt-0.5 shrink-0">{l.icon}</span>
            <p className="text-sm text-white/80 leading-snug">{l.text}</p>
          </div>
        ))}
      </div>
    </div>
  );
}
