import { ImageResponse } from "next/og";
import { OG_CONTENT_TYPE, OG_SIZE, OgFrame, ogOptions } from "@/lib/og";
import { CardsArt, Headline } from "@/lib/poll-poster-ui";

// Link preview for watching a live game. It's the same for every game: who's
// playing and the money are only for people who've logged in.
export const alt = "Watch the poker table live";
export const size = OG_SIZE;
export const contentType = OG_CONTENT_TYPE;

export default async function Image() {
  return new ImageResponse(
    (
      <OgFrame eyebrow="Live table">
        <div style={{ display: "flex", flex: 1, alignItems: "center", justifyContent: "space-between" }}>
          <div style={{ display: "flex", flexDirection: "column" }}>
            <Headline size={126} align="flex-start" top="CARDS ARE" bottom="IN THE AIR" />
            <div style={{ display: "flex", fontSize: 34, color: "rgba(250,250,250,0.8)", marginTop: 36 }}>Tap to follow the table</div>
          </div>
          <CardsArt width={300} height={300} cardW={150} />
        </div>
      </OgFrame>
    ),
    await ogOptions(),
  );
}
