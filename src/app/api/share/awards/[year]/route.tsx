import { ImageResponse } from "next/og";
import { Avatar, DefaultCard, OG, OgFrame, loadAvatars, ogOptions } from "@/lib/og";
import { fetchAllGamesForOg, fetchPlayerRows } from "@/lib/og-data";
import { computeAwards, type AwardId } from "@/lib/awards";

// Shareable awards card: GET /api/share/awards/<year>. 1080x1350 (4:5).
// Public on purpose: it only shows what the public recap page shows.
export const dynamic = "force-dynamic";

const SIZE = { width: 1080, height: 1350 };
const MAX_AWARDS = 8;

const ACCENT: Record<AwardId, string> = {
  "biggest-winner": OG.gold,
  "season-champion": OG.neon,
  "luckiest-night": OG.cyan,
  "most-improved": OG.neon,
  "iron-man": "#60A5FA",
  "most-rebuys": "#FB923C",
  "comeback-kid": "#C084FC",
  "felt-collector": OG.red,
  // Never produced by computeAwards (the yearly night) — only here to keep
  // this Record<AwardId, string> exhaustive now that computeQuarterAwards
  // (backlog F10) adds "quarter-champion" to the shared AwardId union.
  "quarter-champion": OG.neon,
};

export async function GET(_req: Request, { params }: { params: Promise<{ year: string }> }) {
  const { year: yearParam } = await params;
  const base = await ogOptions();
  const year = /^\d{4}$/.test(yearParam) ? parseInt(yearParam, 10) : NaN;
  const notFound = () => new ImageResponse(<DefaultCard />, { ...base, ...SIZE, status: 404 });
  if (!Number.isFinite(year) || year < 2000 || year > 2100) return notFound();

  const games = await fetchAllGamesForOg().catch(() => null);
  if (!games) return notFound();
  let night;
  try {
    night = computeAwards(games, year, new Date());
  } catch {
    return notFound();
  }
  const shown = night.awards.slice(0, MAX_AWARDS);
  if (shown.length === 0) return notFound();

  const avatars = await loadAvatars(await fetchPlayerRows(), shown.map((a) => a.player));
  const rowH = Math.min(118, Math.floor(1010 / shown.length) - 12);
  const av = Math.round(rowH * 0.66);

  return new ImageResponse(
    (
      <OgFrame eyebrow="Awards Night">
        <div style={{ display: "flex", flexDirection: "column", flex: 1 }}>
          <div style={{ display: "flex", fontSize: 72, fontWeight: 800, letterSpacing: -2, lineHeight: 1.1 }}>
            {year} Awards Night
          </div>
          <div style={{ display: "flex", fontSize: 28, color: OG.muted, marginTop: 8 }}>
            {night.gameCount} night{night.gameCount === 1 ? "" : "s"} · {shown.length} awards
          </div>

          <div style={{ display: "flex", flexDirection: "column", gap: 12, marginTop: 28 }}>
            {shown.map((a, i) => {
              const color = ACCENT[a.id] ?? OG.neon;
              const hero = i === 0;
              return (
                <div
                  key={a.id}
                  style={{
                    display: "flex",
                    alignItems: "center",
                    gap: 20,
                    height: rowH,
                    padding: "0 26px",
                    borderRadius: 22,
                    background: hero ? "linear-gradient(90deg, rgba(250,204,21,0.18), rgba(255,255,255,0.04))" : OG.glass,
                    border: hero ? "2px solid rgba(250,204,21,0.55)" : `2px solid ${OG.border}`,
                  }}
                >
                  <Avatar name={a.player} src={avatars[a.player]} size={av} ring={color} />
                  <div style={{ display: "flex", flexDirection: "column", flex: 1, minWidth: 0 }}>
                    <div
                      style={{
                        display: "flex",
                        fontSize: 22,
                        fontWeight: 800,
                        color,
                        textTransform: "uppercase",
                        letterSpacing: 3,
                      }}
                    >
                      {a.title}
                    </div>
                    <div style={{ display: "flex", fontSize: 40, fontWeight: 800, marginTop: 2 }}>{a.player}</div>
                  </div>
                  <div style={{ display: "flex", fontSize: 38, fontWeight: 800, color, textAlign: "right" }}>{a.stat}</div>
                </div>
              );
            })}
          </div>
        </div>
      </OgFrame>
    ),
    { ...base, ...SIZE },
  );
}
