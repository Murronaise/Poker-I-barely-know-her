import { ImageResponse } from "next/og";
import type { ReactNode } from "react";
import { WINNER_PX, loadAvatars, money } from "@/lib/og";
import { groupPicture } from "@/lib/groups/pictures";
import { fetchGameForOg, fetchPlayerRows } from "@/lib/og-data";
import { formatGameDate } from "@/lib/format";
import { computePosterResult, demoGame, type PosterPlayer } from "@/lib/game-poster-data";
import { POSTER_COLORS as C, fit, loadPosterFonts } from "@/lib/poll-poster-ui";
import { Face, GOLD, SendPage, Thing, Title, Words, brief, sendArt } from "@/lib/send-picture";
import { fetchGameEventLog } from "@/lib/game-events-db";
import { computeStoryOfTheNight, hasStory, type StoryOfTheNight as StoryData } from "@/lib/story-of-night";
import { howManyTimes } from "@/lib/story-words";

// "Winner winner chicken dinner", for the group chat after a game (the host's
// "Share results on WhatsApp" button on /games/history/<id>):
//   GET /api/share/game-poster/<id>?v=<cache-buster>[&demo=1|big]
//
// The top three with their winnings, then anyone else who came out ahead, then
// the story of the night if there is one. Nothing on it depends on who has paid,
// so a copy forwarded days later is never out of date: it's each winner's POKER
// net (cash-out − buy-in, same as the Standings tab; food is not part of it).
//
// Public on purpose, like /api/share/game: the game page shows the same nets
// to anyone with the link. `v` is ignored: it only gives each share a fresh
// URL. demo=1 is a sample game; demo=big is 12 players with long names.
export const dynamic = "force-dynamic";

const W = 1080;
/** 4:5, the tallest WhatsApp shows whole. It only grows if the words need the room. */
const H = 1350;
const PAD = 52;
const INNER = W - PAD * 2;
const CACHE = "public, max-age=0, s-maxage=86400, stale-while-revalidate=86400";
// Data errors and blank posters must never be cached: the share button treats
// x-poster-empty as a failure and retries.
const EMPTY_HEADERS = { "Cache-Control": "no-store", "x-poster-empty": "1" };
const MAX_EXTRAS = 8;

type Avatars = Record<string, string | null>;
type Art = Awaited<ReturnType<typeof sendArt>>;

// F9 "story of the night" (2nd sub-pick): up to three extra lines beneath
// the winners celebration — first out, most rebuys, biggest comeback (see
// src/lib/story-of-night.ts for how each is derived, and why it needs B10's
// event log). Renders nothing at all when none of the three apply, which —
// until that migration is applied in a given environment — is every game,
// since `eventLog` is always `[]` there (see the GET handler below).
function StoryLine({ parts }: { parts: { text: string; bold?: boolean; color?: string }[] }) {
  return (
    <div style={{ display: "flex", flexWrap: "wrap", alignItems: "baseline", gap: 8 }}>
      {parts.map((p, i) => (
        <div key={i} style={{ display: "flex", fontSize: 28, fontWeight: p.bold ? 900 : 600, color: p.color ?? "rgba(255,255,255,0.8)" }}>
          {p.text}
        </div>
      ))}
    </div>
  );
}

function StoryOfTheNight({ story }: { story: StoryData }) {
  if (!hasStory(story)) return null;
  const lines: ReactNode[] = [];
  if (story.firstOut) {
    const { player, minutesIn } = story.firstOut;
    lines.push(
      <StoryLine
        key="first-out"
        parts={[
          { text: player, bold: true, color: C.text },
          { text: `first out, busted ${minutesIn} min in` },
        ]}
      />,
    );
  }
  if (story.mostRebuys) {
    const { player, rebuys } = story.mostRebuys;
    lines.push(
      <StoryLine
        key="most-rebuys"
        parts={[
          { text: player, bold: true, color: C.text },
          { text: `rebought the most: ${howManyTimes(rebuys).toLowerCase()}` },
        ]}
      />,
    );
  }
  if (story.biggestComeback) {
    const { player, finalPence } = story.biggestComeback;
    lines.push(
      <StoryLine
        key="comeback"
        parts={[
          { text: player, bold: true, color: C.text },
          { text: "biggest comeback," },
          { text: money(finalPence / 100, true), bold: true, color: C.neon },
        ]}
      />,
    );
  }
  return (
    <div
      style={{
        display: "flex",
        flexDirection: "column",
        width: INNER,
        height: storyHeight(story),
        justifyContent: "center",
        padding: "0 36px",
        borderRadius: 26,
        backgroundImage: "linear-gradient(165deg, rgba(255,255,255,0.08) 0%, rgba(255,255,255,0.03) 100%)",
        border: "1.5px solid rgba(255,255,255,0.14)",
        gap: 12,
      }}
    >
      <div style={{ display: "flex", fontSize: 32, fontWeight: 900 }}>Story of the night</div>
      {lines}
    </div>
  );
}


const storyLines = (s: StoryData) => [s.firstOut, s.mostRebuys, s.biggestComeback].filter(Boolean).length;
const storyHeight = (s: StoryData) => 90 + storyLines(s) * 46;

/** Below the winner's amount. The dish shrinks to make room, and if it's still not enough the page gets longer. */
const AFTER_WINNER = 918;
const FOOTER = 92;
const DISH = { most: 380, least: 185 };
const PILL = { h: 64, gap: 12, pad: 34 };

type Pill = { p: PosterPlayer; name: string; size: number; w: number };

/** The smaller winners in lines, each as wide as its words need. */
function pillLines(extras: PosterPlayer[]): Pill[][] {
  const lines: Pill[][] = [];
  let left = 0;
  for (const p of extras) {
    const name = brief(p.name);
    const size = fit(name, 230, 27, 0.62);
    const w = Math.ceil(PILL.h + PILL.pad + name.length * size * 0.62 + money(p.net, true).length * 27 * 0.6);
    if (w + PILL.gap > left) {
      lines.push([]);
      left = INNER + PILL.gap;
    }
    lines[lines.length - 1].push({ p, name, size, w });
    left -= w + PILL.gap;
  }
  return lines;
}

function planPage(winners: PosterPlayer[], story: StoryData) {
  const extras = winners.slice(3, 3 + MAX_EXTRAS);
  const more = winners.length - 3 - extras.length;
  const lines = pillLines(extras);
  const pills = lines.length ? (lines.length + (more > 0 ? 0.6 : 0)) * (PILL.h + PILL.gap) + 10 : 0;
  const storyTop = AFTER_WINNER + pills;
  const dishTop = storyTop + (hasStory(story) ? storyHeight(story) + 12 : 0);
  const dish = Math.max(DISH.least, Math.min(DISH.most, H - FOOTER - dishTop));
  return { lines, more, storyTop, dishTop, dish, h: Math.max(H, dishTop + dish + FOOTER) };
}

function RunnerUp({ p, src, x }: { p: PosterPlayer; src: string | null | undefined; x: number }) {
  const amount = money(p.net, true);
  return (
    <div style={{ display: "flex", position: "absolute", left: x - 124, top: 545, width: 248, height: 280 }}>
      <Face name={p.name} src={src} size={168} ring="#2fd017" left={40} top={0} />
      <Words left={0} w={248} top={178} h={48} size={fit(brief(p.name), 248, 42, 0.62)}>{brief(p.name)}</Words>
      <Words left={0} w={248} top={224} h={48} size={fit(amount, 248, 42, 0.6)} color={C.neon}>{amount}</Words>
    </div>
  );
}

function Poster({ winners, avatars, date, story, scene, dish, crown }: { winners: PosterPlayer[]; avatars: Avatars; date: string; story: StoryData; scene: Art; dish: Art; crown: Art }) {
  const plan = planPage(winners, story);
  const [first, second, third] = winners;
  const amount = first ? money(first.net, true) : "";
  const dishW = Math.round((plan.dish * dish.w) / dish.h);
  return (
    <SendPage scene={scene} h={plan.h} right={date}>
      <Title words={["Winner", "winner"]} size={134} top={118} />
      <Words size={66} top={246} color={GOLD} style={{ letterSpacing: -2 }}>chicken dinner</Words>
      {first ? <Face name={first.name} src={avatars[first.name]} size={310} ring="linear-gradient(140deg, #fff1a8 0%, #f5b301 50%, #a86b00 100%)" left={385} top={408} /> : null}
      {first ? <Thing art={crown} left={308} top={318} w={250} /> : null}
      {first ? <Words left={260} w={560} top={724} h={74} size={fit(first.name, 560, 66, 0.56)} style={{ letterSpacing: -1.5 }}>{first.name}</Words> : null}
      {first ? <Words left={240} w={600} top={788} h={124} size={fit(amount, 600, 112, 0.6)} color={C.neon} style={{ letterSpacing: -4 }}>{amount}</Words> : null}
      {second ? <RunnerUp p={second} src={avatars[second.name]} x={140} /> : null}
      {third ? <RunnerUp p={third} src={avatars[third.name]} x={940} /> : null}
      {plan.lines.length ? (
        <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: PILL.gap, position: "absolute", left: 0, top: AFTER_WINNER + 8, width: W }}>
          {plan.lines.map((line, i) => (
            <div key={i} style={{ display: "flex", gap: PILL.gap }}>
              {line.map(({ p, name, size }) => (
                <div key={p.name} style={{ display: "flex", alignItems: "center", gap: 12, height: PILL.h, padding: "0 20px 0 7px", borderRadius: 99, background: "#0f1a14", border: "2px solid #1f7a2a" }}>
                  <Face name={p.name} src={avatars[p.name]} size={48} ring="#2fd017" />
                  <div style={{ display: "flex", fontSize: size, fontWeight: 800, whiteSpace: "nowrap" }}>{name}</div>
                  <div style={{ display: "flex", fontSize: 27, fontWeight: 900, color: C.neon }}>{money(p.net, true)}</div>
                </div>
              ))}
            </div>
          ))}
          {plan.more > 0 ? <div style={{ display: "flex", fontSize: 27, fontWeight: 800 }}>{`and ${plan.more} more`}</div> : null}
        </div>
      ) : null}
      {hasStory(story) ? (
        <div style={{ display: "flex", position: "absolute", left: PAD, top: plan.storyTop, width: INNER }}>
          <StoryOfTheNight story={story} />
        </div>
      ) : null}
      <Thing art={dish} left={Math.round((W - dishW) / 2)} top={plan.dishTop} w={dishW} />
      <Words size={38} top={plan.h - 90} weight={600} style={{ gap: 10 }}>
        <div style={{ display: "flex", fontWeight: 900 }}>Lost tonight?</div>
        <div style={{ display: "flex" }}>Settle up with the link below.</div>
      </Words>
    </SendPage>
  );
}

export const GET = groupPicture(async (sb, req, { params }: { params: Promise<{ id: string }> }) => {
  const { id } = await params;
  const demo = new URL(req.url).searchParams.get("demo");

  const isDemo = demo === "1" || demo === "big";
  const fontsP = loadPosterFonts();
  let game: Awaited<ReturnType<typeof fetchGameForOg>>;
  try {
    game = isDemo ? demoGame(demo === "big").game : await fetchGameForOg(id, sb);
  } catch {
    return new Response("Couldn't load the game", { status: 503, headers: EMPTY_HEADERS });
  }
  if (!game || game.players.length === 0) return new Response("Not found", { status: 404, headers: EMPTY_HEADERS });

  // No settlement data on purpose: the poster must not depend on who has paid.
  const { winners } = computePosterResult(game, new Set());
  // B10's event log, for F9's "story of the night" lines — demo games have no
  // real id to look up, so skip the (pointless) query there. fetchGameEventLog
  // never throws and resolves to `[]` for an older game or an environment
  // where the game_events migration hasn't been applied yet, in which case
  // `story` below comes back with every line null and nothing extra renders.
  const [fonts, rows, eventLog] = await Promise.all([
    fontsP,
    fetchPlayerRows(sb),
    isDemo ? Promise.resolve<Awaited<ReturnType<typeof fetchGameEventLog>>>([]) : fetchGameEventLog(sb, game.id),
  ]);
  // Players table unreadable (fetchPlayerRows swallows errors into []): the
  // poster would have no photos. Don't cache that.
  const blank = winners.length === 0 || (!isDemo && rows.length === 0);
  const avatars = await loadAvatars(rows, winners.map((p) => p.name), WINNER_PX);
  const date = formatGameDate(game.playedAt ?? game.date, { weekday: true, year: false }) || game.date;
  const finalNetPenceByPlayer = new Map(
    game.players.map((p) => [p.name.toLowerCase(), Math.round((p.cashOut - p.buyIn) * 100)]),
  );
  const story = computeStoryOfTheNight(eventLog, finalNetPenceByPlayer);
  const [scene, dish, crown] = await Promise.all([sendArt("winner"), sendArt("dish"), sendArt("crown")]);

  return new ImageResponse(<Poster winners={winners} avatars={avatars} date={date} story={story} scene={scene} dish={dish} crown={crown} />, {
    width: W,
    height: planPage(winners, story).h,
    ...(fonts.length ? { fonts } : {}),
    headers: blank ? EMPTY_HEADERS : { "Cache-Control": CACHE },
  });
});
