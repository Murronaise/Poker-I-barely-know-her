import { ImageResponse } from "next/og";
import { Avatar, DefaultCard, OG, OgFrame, loadAvatars, ogOptions } from "@/lib/og";
import { fetchAllGamesForOg, fetchPlayerRows } from "@/lib/og-data";
import { computeQuarterAwards, type AwardId } from "@/lib/awards";
import { isSeasonFinished, parseQuarterRouteParams } from "@/lib/seasons";

// Shareable quarterly wrap card: GET /api/share/wrap/<year>/<quarter>
// (quarter: "q1".."q4"). Same 1080-wide card family as /api/share/awards/
// <year> (reuses the exact same og.tsx pieces), but with at most 4 rows
// (hero + 3, see computeQuarterAwards) instead of the yearly card's up to 8
// — so the canvas height is sized to the actual row count instead of
// reusing the yearly card's fixed 1350px and leaving a large empty bottom
// margin on every wrap. Public on purpose: it only shows what the public
// wrap page shows.
export const dynamic = "force-dynamic";

const WIDTH = 1080;
const ROW_H = 170;
const ROW_GAP = 20;
const HEADER_H = 300;
const BOTTOM_PAD = 60;

const ACCENT: Partial<Record<AwardId, string>> = {
  "quarter-champion": OG.gold,
  "biggest-winner": OG.gold,
  "luckiest-night": OG.cyan,
  "most-rebuys": "#FB923C",
};

export async function GET(
  _req: Request,
  { params }: { params: Promise<{ year: string; quarter: string }> },
) {
  const { year: yearParam, quarter: quarterParam } = await params;
  const base = await ogOptions();
  const notFound = () =>
    new ImageResponse(<DefaultCard />, { ...base, width: WIDTH, height: 630, status: 404 });

  const season = parseQuarterRouteParams(yearParam, quarterParam);
  if (!season) return notFound();

  const now = new Date();
  if (!isSeasonFinished(season, now)) return notFound();

  const games = await fetchAllGamesForOg().catch(() => null);
  if (!games) return notFound();
  let wrap;
  try {
    wrap = computeQuarterAwards(games, season, now);
  } catch {
    return notFound();
  }
  const shown = wrap.awards;
  if (shown.length === 0) return notFound();

  const avatars = await loadAvatars(await fetchPlayerRows(), shown.map((a) => a.player));
  const av = Math.round(ROW_H * 0.6);
  const height = HEADER_H + shown.length * ROW_H + (shown.length - 1) * ROW_GAP + BOTTOM_PAD;

  return new ImageResponse(
    (
      <OgFrame eyebrow="Season Wrap">
        <div style={{ display: "flex", flexDirection: "column", flex: 1 }}>
          <div style={{ display: "flex", fontSize: 72, fontWeight: 800, letterSpacing: -2, lineHeight: 1.1 }}>
            {season.label} Wrap
          </div>
          <div style={{ display: "flex", fontSize: 28, color: OG.muted, marginTop: 8 }}>
            {season.months} · {wrap.gameCount} night{wrap.gameCount === 1 ? "" : "s"}
          </div>

          <div style={{ display: "flex", flexDirection: "column", gap: ROW_GAP, marginTop: 32 }}>
            {shown.map((a, i) => {
              const color = ACCENT[a.id] ?? OG.neon;
              const hero = i === 0;
              return (
                <div
                  key={a.id}
                  style={{
                    display: "flex",
                    alignItems: "center",
                    gap: 24,
                    height: ROW_H,
                    padding: "0 30px",
                    borderRadius: 26,
                    background: hero ? "linear-gradient(90deg, rgba(250,204,21,0.18), rgba(255,255,255,0.04))" : OG.glass,
                    border: hero ? "2px solid rgba(250,204,21,0.55)" : `2px solid ${OG.border}`,
                  }}
                >
                  <Avatar name={a.player} src={avatars[a.player]} size={av} ring={color} />
                  <div style={{ display: "flex", flexDirection: "column", flex: 1, minWidth: 0 }}>
                    <div
                      style={{
                        display: "flex",
                        fontSize: 24,
                        fontWeight: 800,
                        color,
                        textTransform: "uppercase",
                        letterSpacing: 3,
                      }}
                    >
                      {a.title}
                    </div>
                    <div style={{ display: "flex", fontSize: 44, fontWeight: 800, marginTop: 4 }}>{a.player}</div>
                  </div>
                  <div style={{ display: "flex", fontSize: 42, fontWeight: 800, color, textAlign: "right" }}>{a.stat}</div>
                </div>
              );
            })}
          </div>
        </div>
      </OgFrame>
    ),
    { ...base, width: WIDTH, height },
  );
}
