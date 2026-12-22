import { ImageResponse } from "next/og";
import { CARD_BACK } from "@/components/invite/card-back";
import { lookAtInvite } from "@/lib/invite-page-data";
import { DefaultCard, OG, OG_CONTENT_TYPE, OG_SIZE, ogOptions } from "@/lib/og";

// The picture WhatsApp shows with an invite: "Jake, you've been dealt in".
export const alt = "Your invite to Poker Tracker";
export const size = OG_SIZE;
export const contentType = OG_CONTENT_TYPE;
export const dynamic = "force-dynamic";

export default async function Image({ params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  const invite = await lookAtInvite(code).catch(() => null);
  if (invite?.state !== "ready") return new ImageResponse(<DefaultCard />, await ogOptions());

  const card = (left: number, top: number, turn: number) => (
    // eslint-disable-next-line @next/next/no-img-element -- drawn into a picture, not a page
    <img
      src={CARD_BACK}
      alt=""
      width={312}
      height={437}
      style={{ position: "absolute", left, top, transform: `rotate(${turn}deg)` }}
    />
  );
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          background: "#0b1510",
          backgroundImage: "radial-gradient(circle at 26% 50%, #1a6b3f 0%, #0f2e1d 42%, #0b1510 78%)",
          color: OG.text,
          fontFamily: "Geist",
        }}
      >
        {card(56, 122, -14)}
        {card(186, 84, -3)}
        <div
          style={{
            position: "absolute",
            left: 570,
            right: 40,
            top: 0,
            bottom: 0,
            display: "flex",
            flexDirection: "column",
            justifyContent: "center",
            // Long names shrink to stay on one line.
            fontSize: Math.min(100, 1050 / (invite.name.length + 1)),
            fontWeight: 800,
            letterSpacing: -4,
            lineHeight: 1.06,
          }}
        >
          <div style={{ display: "flex" }}>{invite.name},</div>
          <div style={{ display: "flex", fontSize: 100 }}>you&apos;ve been</div>
          <div style={{ display: "flex", fontSize: 100 }}>dealt in</div>
        </div>
      </div>
    ),
    await ogOptions(),
  );
}
