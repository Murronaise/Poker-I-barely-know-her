import { ImageResponse } from "next/og";
import { DefaultCard, OG, TALL_SIZE, loadAvatars, money, netColor, ogOptions } from "@/lib/og";
import { groupPicture } from "@/lib/groups/pictures";
import { fetchGameForOg, fetchPlayerRows } from "@/lib/og-data";
import { formatGameDate } from "@/lib/format";
import { formatMoney } from "@/lib/money";
import { fit, loadPosterFonts } from "@/lib/poll-poster-ui";
import { Face, SendPage, Title, Words, sendArt } from "@/lib/send-picture";

// A finished night's results: GET /api/share/game/<id>. 1080x1350, the tallest
// WhatsApp shows whole.
//
// Public on purpose: /games/history/[id] and its link-preview image are
// readable without logging in, and this only shows what they do (the date,
// who won and lost, the pot). Food and who's paid are left off.
export const dynamic = "force-dynamic";

const MAX_ROWS = 14;
const SIDE = 52;
/** The players' part of the page, between the table and the last line. */
const ROWS = { top: 536, h: 690, gap: 12, tallest: 92 };
const DAYS: Record<string, string> = { Mon: "Monday", Tue: "Tuesday", Wed: "Wednesday", Thu: "Thursday", Fri: "Friday", Sat: "Saturday", Sun: "Sunday" };

export const GET = groupPicture(async (sb, _req, { params }: { params: Promise<{ id: string }> }) => {
  const { id } = await params;
  const base = await ogOptions();
  const game = await fetchGameForOg(id, sb).catch(() => null);
  if (!game || game.players.length === 0) {
    return new ImageResponse(<DefaultCard tall />, { ...base, ...TALL_SIZE, status: 404 });
  }

  const ranked = game.players
    .map((p) => ({ name: p.name, net: p.cashOut - p.buyIn }))
    .sort((a, b) => b.net - a.net);
  const shown = ranked.slice(0, MAX_ROWS);
  const hidden = ranked.length - shown.length;
  const pot = game.totalPot || game.players.reduce((s, p) => s + p.buyIn, 0);
  const [fonts, avatars, scene] = await Promise.all([
    loadPosterFonts(),
    fetchPlayerRows(sb).then((people) => loadAvatars(people, shown.map((p) => p.name))),
    sendArt("results"),
  ]);
  const day = DAYS[formatGameDate(game.date, { weekday: true }).slice(0, 3)];
  const words: [string, string] = [day ? `${day}'s` : "The", "results"];
  const rows = shown.length + (hidden ? 1 : 0);
  const gap = rows > 9 ? 8 : ROWS.gap;
  const rowH = Math.min(ROWS.tallest, Math.floor((ROWS.h + gap) / rows) - gap);
  const face = Math.round(rowH * (rowH < 60 ? 0.84 : 0.7));
  const size = Math.round(rowH * (rowH < 60 ? 0.58 : 0.44)); // a full table still has to be readable
  // The year only when it isn't this one.
  const thisYear = new Date().getFullYear().toString();
  const when = (formatGameDate(game.date) || game.date).replace(new RegExp(` ${thisYear}$`), "");
  const where = `${when}, ${game.players.length} players`;

  return new ImageResponse(
    (
      <SendPage scene={scene} right={game.duration}>
        <Title words={words} size={fit(words.join(" "), 976, 117, 0.475)} top={126} />
        <div style={{ display: "flex", flexDirection: "column", justifyContent: "center", gap, position: "absolute", left: SIDE, top: ROWS.top, width: 1080 - SIDE * 2, height: ROWS.h }}>
          {shown.map((p, i) => (
            <div
              key={`${p.name}-${i}`}
              style={{
                display: "flex",
                alignItems: "center",
                gap: 20,
                height: rowH,
                padding: "0 28px 0 20px",
                borderRadius: 22,
                background: i === 0 ? "#2b210b" : "#11161f",
                border: i === 0 ? "2px solid #f5b301" : "2px solid #262c36",
              }}
            >
              <div style={{ display: "flex", width: 44, justifyContent: "center", fontSize: size, fontWeight: 800, color: i === 0 ? "#FFD54A" : "rgba(255,255,255,0.7)" }}>{String(i + 1)}</div>
              <Face name={p.name} src={avatars[p.name]} size={face} ring={i === 0 ? "#f5b301" : "#4b5563"} />
              <div style={{ display: "flex", flex: 1, fontSize: fit(p.name, 560, size, 0.56), fontWeight: 800, whiteSpace: "nowrap" }}>{p.name}</div>
              <div style={{ display: "flex", fontSize: size + 3, fontWeight: 900, letterSpacing: -1, color: netColor(p.net) }}>{money(p.net, true)}</div>
            </div>
          ))}
          {hidden > 0 ? (
            <div style={{ display: "flex", justifyContent: "center", alignItems: "center", height: rowH, fontSize: 28, fontWeight: 600 }}>{`and ${hidden} more`}</div>
          ) : null}
        </div>
        <Words left={SIDE} top={1244} h={70} size={fit(where, 600, 34, 0.55)} weight={600}>{where}</Words>
        <Words right={SIDE} top={1244} h={70} size={34} weight={600} style={{ gap: 12 }}>
          <div style={{ display: "flex", fontSize: 54, fontWeight: 900, letterSpacing: -2, color: OG.cyan }}>{formatMoney(pot, { short: true })}</div>
          <div style={{ display: "flex" }}>in the pot</div>
        </Words>
      </SendPage>
    ),
    { ...base, ...TALL_SIZE, ...(fonts.length ? { fonts } : {}) },
  );
});
