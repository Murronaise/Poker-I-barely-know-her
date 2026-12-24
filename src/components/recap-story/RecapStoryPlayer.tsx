"use client";

import { siteAddress } from "@/lib/groups/ask-site";
import Link, { useRouter } from "@/lib/groups/nav";
import { useState } from "react";
import { toast } from "sonner";
import { useMyIdentity } from "@/lib/my-identity";
import { usePreviousPath } from "@/lib/nav-history";
import type { RecapStory } from "@/lib/recap-story";
import { shareImage } from "@/lib/share-image";
import StoryPlayer, { type Slide } from "./StoryPlayer";
import { AWARD_COLOR, AwardSlide, CoverSlide, MoneySlide, PodiumSlide, PointsSlide, YourYearSlide, photoSrc, type Photos } from "./slides";
import styles from "./story.module.css";

/**
 * The year in poker as a tap-through story, covering the whole screen.
 */
export default function RecapStoryPlayer({ story, photos }: { story: RecapStory; photos: Photos }) {
  const router = useRouter();
  const previous = usePreviousPath();
  const me = useMyIdentity()?.playerName?.trim().toLowerCase();
  const myYear = me ? story.players.find((p) => p.name.toLowerCase() === me) : undefined;

  const slides: Slide[] = [
    { id: "cover", ms: 6000, node: <CoverSlide story={story} photos={photos} /> },
    { id: "money", ms: 7000, node: <MoneySlide story={story} /> },
    ...story.awards.map((a) => ({
      id: a.id,
      ms: 7600,
      photo: photoSrc(photos, a.player, 828),
      node: <AwardSlide award={a} photos={photos} color={AWARD_COLOR[a.id]} />,
    })),
    ...(story.points
      ? [{
          id: "points",
          ms: 7600,
          photo: photoSrc(photos, story.points.best[0], 828),
          node: <PointsSlide points={story.points} photos={photos} />,
        }]
      : []),
    ...(myYear
      ? [{
          id: "you",
          ms: 8000,
          photo: photoSrc(photos, myYear.name, 828),
          node: <YourYearSlide player={myYear} of={story.players.length} photos={photos} />,
        }]
      : []),
    {
      id: "podium",
      ms: null,
      node: (
        <PodiumSlide story={story} photos={photos}>
          <SharePodium year={story.year} />
          <Link href={`/recap/${story.year}`} className={`${styles.cta} ${styles.ctaAlt}`}>
            See the full recap
          </Link>
        </PodiumSlide>
      ),
    },
  ];

  return (
    <StoryPlayer
      title={`${story.year} in Poker`}
      label={`${story.year} in Poker, the story`}
      slides={slides}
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
    <button type="button" className={`${styles.cta} ${styles.ctaMain}`} onClick={share} aria-disabled={busy}>
      {busy ? "Preparing…" : "Share the podium"}
    </button>
  );
}
