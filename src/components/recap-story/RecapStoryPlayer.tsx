"use client";

import { useEffect, useState } from "react";
import { toast } from "sonner";
import { siteAddress } from "@/lib/groups/ask-site";
import { useRouter } from "@/lib/groups/nav";
import { formatMoney } from "@/lib/money";
import { useMyIdentity } from "@/lib/my-identity";
import { usePreviousPath } from "@/lib/nav-history";
import { questionsFor, type RecapStory } from "@/lib/recap-story";
import { shareImage } from "@/lib/share-image";
import StoryPlayer, { type Slide } from "./StoryPlayer";
import { FrontPage, LastPage, QuestionPage, pictureOf, shareLook } from "./YearPages";
import { photoSrc, type Photos } from "./slides";

const ASK_MS = 1700;
const TELL_MS = 5600;

/** The question somebody left from, to look at its night: coming back opens there. */
let leftAt: { year: number; id: string } | null = null;

/** The year as a story, covering the whole screen: one question at a time, then the answer. */
export default function RecapStoryPlayer({ story, photos }: { story: RecapStory; photos: Photos }) {
  const router = useRouter();
  const previous = usePreviousPath();
  const questions = questionsFor(story, useMyIdentity()?.playerName?.trim());
  const [startAt] = useState(() => (leftAt?.year === story.year ? leftAt.id : undefined));
  useEffect(() => {
    leftAt = null;
  }, []);

  const count = (n: number, one: string) => `${n} ${one}${n === 1 ? "" : "s"}`;
  const slides: Slide[] = [
    {
      id: "front",
      ms: null,
      bare: true,
      node: (
        <FrontPage
          story={story}
          photos={photos}
          sums={`${count(story.nights, "night")}, ${count(story.players.length, "player")} and ${formatMoney(story.totalPot, { short: true })} in the pots.`}
          onYear={(year) => router.replace(`/recap/${year}/story`)}
        />
      ),
    },
    ...questions.map((q): Slide => ({
      id: q.id,
      ms: ASK_MS + TELL_MS,
      asks: ASK_MS,
      photo: [pictureOf(q), ...q.names.map((name) => photoSrc(photos, name, q.id === "top" ? 640 : 828))],
      node: (
        <QuestionPage
          question={q}
          story={story}
          photos={photos}
          onLeave={() => {
            leftAt = { year: story.year, id: q.id };
          }}
        />
      ),
    })),
    { id: "end", ms: null, bare: true, node: <LastPage story={story} questions={questions} photos={photos} share={<SharePodium year={story.year} />} /> },
  ];

  return (
    <StoryPlayer
      // Another year starts from its own front.
      key={story.year}
      title={String(story.year)}
      label={`${story.year} in poker, the story`}
      slides={slides}
      startAt={startAt}
      onClose={() => {
        if (previous !== null) router.back();
        else router.push(`/recap/${story.year}`);
      }}
    />
  );
}

function SharePodium({ year }: { year: number }) {
  const [busy, setBusy] = useState(false);
  const share = async () => {
    if (busy) return;
    setBusy(true);
    const outcome = await shareImage({
      imageUrl: siteAddress(`/api/share/podium/${year}`),
      fileName: `poker-podium-${year}.png`,
      title: `${year} in Poker`,
      url: `${window.location.origin}${siteAddress(`/recap/${year}/story`)}`,
    });
    setBusy(false);
    if (outcome === "downloaded") toast.success("Podium picture downloaded.");
    if (outcome === "link-copied") toast.success("Couldn't make the picture. Link copied instead.");
    if (outcome === "failed") toast.error("Couldn't share the podium. Try again.");
  };
  return (
    <button type="button" className={shareLook} onClick={share} aria-disabled={busy}>
      {busy ? "Preparing…" : "Share the podium"}
    </button>
  );
}
