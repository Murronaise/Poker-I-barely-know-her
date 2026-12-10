import { ImageResponse } from "next/og";
import type { CSSProperties, ReactNode } from "react";
import type { HistoricalGame } from "@/lib/historical-games";
import { supabase } from "@/lib/supabase";
import { initials, loadAvatars, money } from "@/lib/og";
import { fetchGameForOg, fetchPlayerRows } from "@/lib/og-data";
import { formatGameDate } from "@/lib/format";
import { ADMIN_PLAYER } from "@/lib/local-store";
import { computePosterResult, demoGame, type PosterPlayer, type PosterResult } from "@/lib/game-poster-data";
import { BrandBar, CardsArt, Headline, POSTER_COLORS, PosterShell, loadPosterFonts } from "@/lib/poll-poster-ui";

// PROTOTYPE: "results are in / pay up" poster for the group chat after a game.
//   GET /api/share/game-poster/<id>?variant=a|b[&demo=1]
// 1080x1350 portrait, same visual system as /api/share/poll-poster.
//   a: split layout, WINNERS tiles over a PAY UP list with paid/unpaid chips
//   b: podium for the winners over a "wall of shame" grid with PAID stamps
// demo=1 swaps in a sample game (5 losers, 2 paid) so both chip states show.
export const dynamic = "force-dynamic";

const W = 1080;
const H = 1350;
const PAD = 72;
const INNER = W - PAD * 2;

const C = {
  ...POSTER_COLORS,
  red: "#FF4D6D",
  amber: "#FFB020",
  redGlow: "rgba(255,77,109,0.55)",
};

type Avatars = Record<string, string | null>;
type Data = { r: PosterResult; avatars: Avatars; date: string };

// ---------------------------------------------------------------------------
// Small pieces
// ---------------------------------------------------------------------------

/** Font size that fits `text` in `maxW` (Geist 800-900 caps-ish width). */
function fit(text: string, maxW: number, base: number, k = 0.6): number {
  return Math.max(20, Math.min(base, Math.floor(maxW / Math.max(1, text.length * k))));
}

function Txt({ children, size, weight = 800, color = C.text, maxW, style }: { children: string; size: number; weight?: number; color?: string; maxW?: number; style?: CSSProperties }) {
  return (
    <div
      style={{
        display: "block",
        fontSize: size,
        fontWeight: weight,
        color,
        lineHeight: 1.1,
        whiteSpace: "nowrap",
        overflow: "hidden",
        textOverflow: "ellipsis",
        ...(maxW ? { maxWidth: maxW } : {}),
        ...style,
      }}
    >
      {children}
    </div>
  );
}

function Mono({ children, size = 20, color = C.muted, spacing = 5 }: { children: ReactNode; size?: number; color?: string; spacing?: number }) {
  return (
    <div style={{ display: "flex", fontFamily: "Geist Mono", fontSize: size, fontWeight: 700, letterSpacing: spacing, color }}>{children}</div>
  );
}

function Tick({ size, color, stroke = 3.4 }: { size: number; color: string; stroke?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24">
      <path d="M4 12.5 L9.5 18 L20 6.5" fill="none" stroke={color} strokeWidth={stroke} strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function Crown({ size, color }: { size: number; color: string }) {
  return (
    <svg width={size} height={size * 0.75} viewBox="0 0 24 18">
      <path d="M1 4 L6.5 9 L12 1 L17.5 9 L23 4 L20.5 17 H3.5 Z" fill={color} />
    </svg>
  );
}

/** Round photo (or initials) with a coloured ring and optional glow / paid badge. */
function Av({ name, src, size, ring, glow, badge }: { name: string; src: string | null | undefined; size: number; ring: string; glow?: string; badge?: boolean }) {
  const bw = Math.max(3, Math.round(size / 24));
  const inner = size - bw * 2;
  const b = Math.round(size * 0.32);
  return (
    <div
      style={{
        display: "flex",
        position: "relative",
        width: size,
        height: size,
        borderRadius: size,
        padding: bw,
        background: ring,
        boxShadow: glow ? `0 0 ${Math.round(size * 0.28)}px ${glow}` : "0 10px 30px rgba(0,0,0,0.5)",
      }}
    >
      {src ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={src} width={inner} height={inner} alt="" style={{ borderRadius: inner, objectFit: "cover" }} />
      ) : (
        <div
          style={{
            display: "flex",
            width: inner,
            height: inner,
            borderRadius: inner,
            alignItems: "center",
            justifyContent: "center",
            background: "linear-gradient(140deg, #232A36 0%, #12161E 100%)",
            fontSize: Math.round(inner * 0.38),
            fontWeight: 900,
            color: C.text,
          }}
        >
          {initials(name)}
        </div>
      )}
      {badge ? (
        <div
          style={{
            display: "flex",
            position: "absolute",
            right: -Math.round(b * 0.12),
            bottom: -Math.round(b * 0.12),
            width: b,
            height: b,
            borderRadius: b,
            alignItems: "center",
            justifyContent: "center",
            background: C.neon,
            border: `${Math.max(2, Math.round(b / 9))}px solid ${C.bg}`,
          }}
        >
          <Tick size={Math.round(b * 0.62)} color={C.ink} stroke={4} />
        </div>
      ) : null}
    </div>
  );
}

function Chip({ kind, scale = 1 }: { kind: "paid" | "unpaid" | "host"; scale?: number }) {
  const fs = Math.round(19 * scale);
  const base: CSSProperties = {
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    gap: 8 * scale,
    width: Math.round(150 * scale),
    height: Math.round(44 * scale),
    borderRadius: 999,
    fontSize: fs,
    fontWeight: 900,
    letterSpacing: 2.5 * scale,
  };
  if (kind === "paid")
    return (
      <div style={{ ...base, color: C.neon, border: "2px solid rgba(57,255,20,0.55)", background: "rgba(57,255,20,0.08)" }}>
        <Tick size={Math.round(fs * 1.05)} color={C.neon} />
        PAID
      </div>
    );
  if (kind === "host")
    return <div style={{ ...base, color: C.faint, border: "1.5px solid rgba(255,255,255,0.16)" }}>HOST</div>;
  return (
    <div
      style={{
        ...base,
        color: C.ink,
        backgroundImage: `linear-gradient(90deg, ${C.amber} 0%, ${C.red} 100%)`,
        boxShadow: `0 0 22px ${C.redGlow}`,
      }}
    >
      UNPAID
    </div>
  );
}

/** Segmented bar: one segment per loser, lit when paid, notch at the majority. */
function Progress({ r, width }: { r: PosterResult; width: number }) {
  if (r.owing === 0) return null;
  const gap = r.owing > 8 ? 6 : 10;
  const segW = (width - gap * (r.owing - 1)) / r.owing;
  const notchX = r.threshold * segW + (r.threshold - 0.5) * gap;
  return (
    <div style={{ display: "flex", flexDirection: "column", width }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-end", marginBottom: 16 }}>
        <div style={{ display: "flex", alignItems: "flex-end", gap: 14 }}>
          <div style={{ display: "flex", alignItems: "flex-end" }}>
            <div style={{ display: "flex", fontSize: 44, fontWeight: 900, letterSpacing: -1, lineHeight: 1, color: C.text }}>{String(r.paidCount)}</div>
            <div style={{ display: "flex", fontSize: 30, fontWeight: 600, lineHeight: 1, color: C.faint, marginLeft: 3, marginBottom: 2 }}>{`/${r.owing}`}</div>
          </div>
          <div style={{ display: "flex", marginBottom: 4 }}>
            <Mono size={20} color={C.muted} spacing={4}>PAID</Mono>
          </div>
        </div>
        {r.reached ? (
          <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 2 }}>
            <Tick size={26} color={C.neon} />
            <Mono size={20} color={C.neon} spacing={4}>WINNERS GET PAID</Mono>
          </div>
        ) : (
          <Mono size={20} color={C.muted} spacing={4}>
            WINNERS PAID AT <span style={{ color: C.neon, marginLeft: 12 }}>{r.threshold}</span>
          </Mono>
        )}
      </div>
      <div style={{ display: "flex", position: "relative", width, height: 22 }}>
        {Array.from({ length: r.owing }, (_, i) => {
          const on = i < r.paidCount;
          return (
            <div
              key={i}
              style={{
                position: "absolute",
                left: i * (segW + gap),
                top: 3,
                width: segW,
                height: 16,
                borderRadius: 16,
                background: on ? "linear-gradient(90deg, #39FF14 0%, #7DFF5A 100%)" : "rgba(255,255,255,0.10)",
                boxShadow: on ? "0 0 16px rgba(57,255,20,0.65)" : "0 0 0 rgba(0,0,0,0)",
              }}
            />
          );
        })}
        <div style={{ position: "absolute", left: notchX - 2, top: -6, width: 4, height: 34, borderRadius: 4, background: r.reached ? C.neon : C.text }} />
      </div>
    </div>
  );
}

function Evens({ list, avatars }: { list: PosterPlayer[]; avatars: Avatars }) {
  if (list.length === 0) return null;
  return (
    <div style={{ display: "flex", alignItems: "center", gap: 18 }}>
      <Mono size={18} color={C.faint} spacing={4}>BROKE EVEN</Mono>
      {list.slice(0, 5).map((p) => (
        <div key={p.name} style={{ display: "flex", alignItems: "center", gap: 10 }}>
          <Av name={p.name} src={avatars[p.name]} size={40} ring="rgba(255,255,255,0.22)" />
          <Txt size={24} weight={600} color={C.muted} maxW={150}>{p.name}</Txt>
        </div>
      ))}
    </div>
  );
}

function PayUpTitle({ size }: { size: number }) {
  return (
    <div
      style={{
        display: "flex",
        fontSize: size,
        fontWeight: 900,
        letterSpacing: -size * 0.04,
        lineHeight: 0.9,
        color: "transparent",
        backgroundImage: `linear-gradient(90deg, ${C.amber} 0%, ${C.red} 70%)`,
        backgroundClip: "text",
      }}
    >
      PAY UP
    </div>
  );
}

// ---------------------------------------------------------------------------
// Variant A: split layout
// ---------------------------------------------------------------------------

function WinnerTile({ p, avatars, w, h, rank, horizontal }: { p: PosterPlayer; avatars: Avatars; w: number; h: number; rank: number; horizontal: boolean }) {
  const top = rank === 0;
  const amount = money(p.net, true);
  const box: CSSProperties = {
    display: "flex",
    width: w,
    height: h,
    borderRadius: 28,
    backgroundImage: top
      ? "linear-gradient(165deg, rgba(57,255,20,0.24) 0%, rgba(57,255,20,0.05) 65%, rgba(255,255,255,0.03) 100%)"
      : "linear-gradient(165deg, rgba(255,255,255,0.09) 0%, rgba(255,255,255,0.03) 100%)",
    border: top ? "2px solid rgba(57,255,20,0.8)" : "1.5px solid rgba(255,255,255,0.14)",
    boxShadow: top ? "0 0 40px rgba(57,255,20,0.35), 0 20px 50px rgba(0,0,0,0.5)" : "0 20px 50px rgba(0,0,0,0.45)",
  };
  if (horizontal) {
    const av = Math.round(h * 0.68);
    const textW = w - av - 36 * 2 - 26;
    return (
      <div style={{ ...box, alignItems: "center", padding: "0 36px", gap: 26 }}>
        <Av name={p.name} src={avatars[p.name]} size={av} ring={C.neon} glow={top ? "rgba(57,255,20,0.55)" : undefined} badge={p.paid && !p.host} />
        <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
          <Txt size={fit(p.name, textW, 40)} maxW={textW}>{p.name}</Txt>
          <Txt size={fit(amount, textW, 54, 0.62)} weight={900} color={C.neon} style={{ textShadow: "0 0 24px rgba(57,255,20,0.55)" }}>{amount}</Txt>
        </div>
      </div>
    );
  }
  const av = Math.round(Math.min(h * 0.46, w * 0.56));
  const textW = w - 24;
  return (
    <div style={{ ...box, flexDirection: "column", alignItems: "center", justifyContent: "center", gap: Math.round(h * 0.04) }}>
      <Av name={p.name} src={avatars[p.name]} size={av} ring={C.neon} glow={top ? "rgba(57,255,20,0.55)" : "rgba(57,255,20,0.18)"} badge={p.paid && !p.host} />
      <Txt size={fit(p.name, textW, Math.round(h * 0.15))} maxW={textW} style={{ marginTop: 6 }}>{p.name}</Txt>
      <Txt size={fit(amount, textW, Math.round(h * 0.19), 0.62)} weight={900} color={C.neon} style={{ textShadow: "0 0 20px rgba(57,255,20,0.5)" }}>{amount}</Txt>
    </div>
  );
}

function LoserRow({ p, avatars, h }: { p: PosterPlayer; avatars: Avatars; h: number }) {
  const owe = !p.paid && !p.host;
  const av = Math.round(h * 0.7);
  const fs = Math.round(h * 0.42);
  const chipScale = Math.min(1, h / 70);
  const amount = money(p.net);
  const nameW = INNER - 28 * 2 - av - 22 - 170 * chipScale - 22 - amount.length * fs * 0.62 - 20;
  return (
    <div
      style={{
        display: "flex",
        alignItems: "center",
        height: h,
        padding: "0 28px 0 18px",
        gap: 22,
        borderRadius: Math.round(h * 0.32),
        backgroundImage: owe
          ? "linear-gradient(90deg, rgba(255,77,109,0.20) 0%, rgba(255,77,109,0.05) 60%, rgba(255,255,255,0.03) 100%)"
          : "linear-gradient(90deg, rgba(255,255,255,0.06) 0%, rgba(255,255,255,0.025) 100%)",
        border: owe ? "1.5px solid rgba(255,77,109,0.55)" : "1.5px solid rgba(255,255,255,0.10)",
      }}
    >
      <Av name={p.name} src={avatars[p.name]} size={av} ring={owe ? C.red : "rgba(255,255,255,0.25)"} glow={owe ? "rgba(255,77,109,0.35)" : undefined} />
      <div style={{ display: "flex", flex: 1 }}>
        <Txt size={fit(p.name, nameW, fs)} maxW={nameW} color={owe ? C.text : C.muted}>{p.name}</Txt>
      </div>
      <Txt size={fs} weight={900} color={owe ? C.red : C.faint} style={owe ? {} : { textDecoration: "line-through" }}>{amount}</Txt>
      <Chip kind={p.host ? "host" : p.paid ? "paid" : "unpaid"} scale={chipScale} />
    </div>
  );
}

function VariantA({ r, avatars, date }: Data) {
  const nW = r.winners.length;
  const nL = r.losers.length;
  const crowded = nW + nL > 9;
  const headSize = crowded ? 96 : 112;
  const headH = Math.round(headSize * 0.86 * 2);
  // winners
  const horizontal = nW <= 2;
  const wRows = nW > 5 ? 2 : 1;
  const wCols = Math.max(1, Math.ceil(nW / wRows));
  const wGap = 16;
  const tileW = Math.floor((INNER - wGap * (wCols - 1)) / wCols);
  const tileH = horizontal ? (crowded ? 128 : 150) : wRows === 2 ? 150 : crowded ? 176 : 200;
  const winnersH = nW ? 28 + 16 + tileH * wRows + wGap * (wRows - 1) : 0;
  // losers
  const lGap = nL > 7 ? 8 : 12;
  const evensH = r.evens.length ? 40 + 26 : 0;
  const fixed = PAD * 2 + 58 + 34 + headH + 40 + winnersH + 44 + 62 + 20 + 26 + (r.owing ? 76 : 0) + evensH;
  const rowH = nL ? Math.max(46, Math.min(76, Math.floor((H - fixed - lGap * (nL - 1)) / nL))) : 0;
  const losers = [...r.losers].sort((a, b) => Number(a.paid || a.host) - Number(b.paid || b.host) || a.net - b.net);

  return (
    <PosterShell w={W} h={H} pad={PAD}>
      <BrandBar right={date} />
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginTop: 34, height: headH }}>
        <Headline size={headSize} align="flex-start" top="RESULTS" bottom="ARE IN" />
        <div style={{ display: "flex", width: 250, height: headH + 30, marginRight: 10 }}>
          <CardsArt width={250} height={headH + 30} cardW={Math.round(headH * 0.5)} />
        </div>
      </div>
      <div style={{ display: "flex", flex: 1, minHeight: 30 }} />
      {nW ? (
        <div style={{ display: "flex", flexDirection: "column" }}>
          <Mono size={22} color={C.neon} spacing={6}>WINNERS</Mono>
          <div style={{ display: "flex", flexWrap: "wrap", gap: wGap, marginTop: 16, width: INNER }}>
            {r.winners.map((p, i) => (
              <WinnerTile key={p.name} p={p} avatars={avatars} w={tileW} h={tileH} rank={i} horizontal={horizontal} />
            ))}
          </div>
        </div>
      ) : null}
      <div style={{ display: "flex", flex: 1, minHeight: 34 }} />
      {nL ? (
        <div style={{ display: "flex", flexDirection: "column" }}>
          <div style={{ display: "flex", alignItems: "flex-end", justifyContent: "space-between", height: 62 }}>
            <PayUpTitle size={66} />
            <Mono size={20} color={C.muted} spacing={4}>
              LOSERS <span style={{ color: C.faint, margin: "0 12px" }}>→</span> {ADMIN_PLAYER.toUpperCase()}
            </Mono>
          </div>
          <div style={{ display: "flex", flexDirection: "column", gap: lGap, marginTop: 20 }}>
            {losers.map((p) => (
              <LoserRow key={p.name} p={p} avatars={avatars} h={rowH} />
            ))}
          </div>
          <div style={{ display: "flex", marginTop: 26 }}>
            <Progress r={r} width={INNER} />
          </div>
        </div>
      ) : null}
      {r.evens.length ? (
        <div style={{ display: "flex", marginTop: 26 }}>
          <Evens list={r.evens} avatars={avatars} />
        </div>
      ) : null}
    </PosterShell>
  );
}

// ---------------------------------------------------------------------------
// Variant B: podium + wall of shame
// ---------------------------------------------------------------------------

function PodiumSpot({ p, avatars, size, first }: { p: PosterPlayer; avatars: Avatars; size: number; first: boolean }) {
  const amount = money(p.net, true);
  const w = first ? 340 : 260;
  return (
    <div style={{ display: "flex", flexDirection: "column", alignItems: "center", width: w }}>
      {first ? (
        <div style={{ display: "flex", marginBottom: 10 }}>
          <Crown size={52} color={C.neon} />
        </div>
      ) : null}
      <Av name={p.name} src={avatars[p.name]} size={size} ring={first ? C.neon : "rgba(57,255,20,0.7)"} glow={first ? "rgba(57,255,20,0.6)" : "rgba(57,255,20,0.22)"} badge={p.paid && !p.host} />
      <Txt size={fit(p.name, w - 10, first ? 44 : 32)} maxW={w - 10} style={{ marginTop: first ? 18 : 14 }}>{p.name}</Txt>
      <Txt
        size={fit(amount, w - 10, first ? 60 : 40, 0.62)}
        weight={900}
        color={C.neon}
        style={{ marginTop: 4, textShadow: first ? "0 0 26px rgba(57,255,20,0.7)" : "0 0 18px rgba(57,255,20,0.45)" }}
      >
        {amount}
      </Txt>
    </div>
  );
}

function ShameTile({ p, avatars, w, h }: { p: PosterPlayer; avatars: Avatars; w: number; h: number }) {
  const owe = !p.paid && !p.host;
  const amount = money(p.net);
  const av = Math.round(Math.min(h * 0.46, w * 0.58));
  const pt = Math.round((h - av - h * 0.36) / 2);
  const textW = w - 24;
  const stampFs = Math.round(Math.min(w * 0.13, av * 0.3, 32));
  const stampH = Math.round(stampFs * 1.5);
  return (
    <div
      style={{
        display: "flex",
        position: "relative",
        flexDirection: "column",
        alignItems: "center",
        width: w,
        height: h,
        paddingTop: pt,
        borderRadius: 26,
        backgroundImage: owe
          ? "linear-gradient(165deg, rgba(255,77,109,0.22) 0%, rgba(255,77,109,0.05) 65%, rgba(255,255,255,0.02) 100%)"
          : "linear-gradient(165deg, rgba(255,255,255,0.07) 0%, rgba(255,255,255,0.02) 100%)",
        border: owe ? "2px solid rgba(255,77,109,0.75)" : "1.5px solid rgba(255,255,255,0.10)",
        boxShadow: owe ? "0 0 34px rgba(255,77,109,0.30), 0 20px 40px rgba(0,0,0,0.45)" : "0 20px 40px rgba(0,0,0,0.4)",
      }}
    >
      <div style={{ display: "flex", flexDirection: "column", alignItems: "center", opacity: owe || p.host ? 1 : 0.5 }}>
        <Av name={p.name} src={avatars[p.name]} size={av} ring={owe ? C.red : "rgba(255,255,255,0.3)"} glow={owe ? "rgba(255,77,109,0.4)" : undefined} />
        <Txt size={fit(p.name, textW, Math.round(h * 0.13))} maxW={textW} style={{ marginTop: Math.round(h * 0.05) }}>{p.name}</Txt>
        <Txt
          size={fit(amount, textW, Math.round(h * 0.14), 0.62)}
          weight={900}
          color={owe ? C.red : C.muted}
          style={{ marginTop: 2, ...(owe || p.host ? {} : { textDecoration: "line-through" }) }}
        >
          {amount}
        </Txt>
      </div>
      {p.paid && !p.host ? (
        <div style={{ display: "flex", position: "absolute", left: 0, top: pt + av / 2 - stampH / 2, width: w, height: stampH, justifyContent: "center" }}>
          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: Math.round(stampFs * 0.25),
              height: stampH,
              padding: `0 ${Math.round(stampFs * 0.45)}px`,
              border: `${Math.max(3, Math.round(stampFs / 9))}px solid ${C.neon}`,
              borderRadius: Math.round(stampFs * 0.3),
              color: C.neon,
              fontSize: stampFs,
              fontWeight: 900,
              letterSpacing: stampFs * 0.1,
              transform: "rotate(-12deg)",
              background: "rgba(14,17,23,0.72)",
              boxShadow: "0 0 22px rgba(57,255,20,0.45)",
            }}
          >
            <Tick size={Math.round(stampFs * 0.85)} color={C.neon} stroke={4} />
            PAID
          </div>
        </div>
      ) : p.host ? (
        <div style={{ display: "flex", position: "absolute", top: 12, right: 12 }}>
          <Chip kind="host" scale={0.6} />
        </div>
      ) : null}
    </div>
  );
}

function VariantB({ r, avatars, date }: Data) {
  const nW = r.winners.length;
  const nL = r.losers.length;
  const podium = r.winners.slice(0, 3);
  const extras = r.winners.slice(3);
  const crowded = nL > 6 || nW > 4;
  const firstAv = crowded ? 124 : 170;
  const sideAv = crowded ? 90 : 118;
  // losers: one "line-up" row up to 5, then a grid
  const cols = nL <= 5 ? Math.max(1, nL) : nL === 6 ? 3 : nL <= 8 ? 4 : nL <= 10 ? 5 : 6;
  const rows = Math.max(1, Math.ceil(nL / cols));
  const gGap = 16;
  const tileW = Math.min(300, Math.floor((INNER - gGap * (cols - 1)) / cols));
  const podiumH = 44 + 10 + firstAv + 18 + 48 + 70;
  const extrasH = extras.length ? 62 + 24 : 0;
  const fixed = PAD * 2 + 58 + 30 + 130 + 24 + podiumH + extrasH + 30 + 26 + 18 + 30 + (r.owing ? 82 : 0) + (r.evens.length ? 66 : 0);
  const tileH = Math.max(120, Math.min(250, Math.floor((H - fixed - gGap * (rows - 1)) / rows)));
  const losers = [...r.losers].sort((a, b) => Number(a.paid || a.host) - Number(b.paid || b.host) || a.net - b.net);
  const order = podium.length === 3 ? [podium[1], podium[0], podium[2]] : podium.length === 2 ? [podium[1], podium[0]] : podium;

  return (
    <PosterShell w={W} h={H} pad={PAD}>
      <BrandBar right={date} />
      {/* headline: one line, metallic PAY + neon UP */}
      <div style={{ display: "flex", justifyContent: "center", alignItems: "center", marginTop: 30, position: "relative", height: 130 }}>
        <div style={{ display: "flex", fontSize: 150, fontWeight: 900, letterSpacing: -6.5, lineHeight: 0.86, color: "transparent", backgroundImage: "linear-gradient(180deg, #FFFFFF 0%, #FFFFFF 45%, #C9CED8 100%)", backgroundClip: "text" }}>
          PAY
        </div>
        <div style={{ display: "flex", width: 32 }} />
        <div style={{ display: "flex", fontSize: 150, fontWeight: 900, letterSpacing: -6.5, lineHeight: 0.86, color: C.neon, textShadow: "0 0 24px rgba(57,255,20,0.75), 0 0 70px rgba(57,255,20,0.45)" }}>
          UP
        </div>
      </div>
      <div style={{ display: "flex", flex: 1, minHeight: 24 }} />
      {/* podium */}
      {nW ? (
        <div style={{ display: "flex", justifyContent: "center", alignItems: "flex-end", position: "relative" }}>
          <div
            style={{
              position: "absolute",
              left: INNER / 2 - 330,
              top: -40,
              width: 660,
              height: 420,
              backgroundImage: "radial-gradient(circle at 50% 45%, rgba(57,255,20,0.22) 0%, rgba(57,255,20,0.06) 40%, rgba(57,255,20,0) 68%)",
            }}
          />
          {order.map((p) => (
            <div key={p.name} style={{ display: "flex", marginBottom: p === podium[0] ? 0 : 14 }}>
              <PodiumSpot p={p} avatars={avatars} size={p === podium[0] ? firstAv : sideAv} first={p === podium[0]} />
            </div>
          ))}
        </div>
      ) : null}
      {extras.length ? (
        <div style={{ display: "flex", justifyContent: "center", gap: 14, marginTop: 24 }}>
          {extras.map((p) => (
            <div key={p.name} style={{ display: "flex", alignItems: "center", gap: 12, padding: "8px 20px 8px 8px", borderRadius: 999, background: "rgba(255,255,255,0.05)", border: "1.5px solid rgba(57,255,20,0.35)" }}>
              <Av name={p.name} src={avatars[p.name]} size={46} ring="rgba(57,255,20,0.7)" badge={p.paid && !p.host} />
              <Txt size={24} maxW={130}>{p.name}</Txt>
              <Txt size={24} weight={900} color={C.neon}>{money(p.net, true)}</Txt>
            </div>
          ))}
        </div>
      ) : null}
      <div style={{ display: "flex", flex: 1, minHeight: 30 }} />
      {/* wall of shame */}
      {nL ? (
        <div style={{ display: "flex", flexDirection: "column" }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
            <Mono size={22} color={C.red} spacing={6}>WALL OF SHAME</Mono>
            <Mono size={20} color={C.muted} spacing={4}>
              PAY <span style={{ color: C.text, marginLeft: 12 }}>{ADMIN_PLAYER.toUpperCase()}</span>
            </Mono>
          </div>
          <div style={{ display: "flex", flexWrap: "wrap", justifyContent: "center", gap: gGap, marginTop: 18, width: INNER }}>
            {losers.map((p) => (
              <ShameTile key={p.name} p={p} avatars={avatars} w={tileW} h={tileH} />
            ))}
          </div>
          <div style={{ display: "flex", marginTop: 30 }}>
            <Progress r={r} width={INNER} />
          </div>
        </div>
      ) : null}
      {r.evens.length ? (
        <div style={{ display: "flex", marginTop: 26 }}>
          <Evens list={r.evens} avatars={avatars} />
        </div>
      ) : null}
    </PosterShell>
  );
}

// ---------------------------------------------------------------------------

async function loadSettled(gameId: string): Promise<Set<string>> {
  try {
    const { data } = await supabase.from("game_settlements").select("player_key").eq("game_id", gameId);
    return new Set(((data as { player_key: string }[] | null) ?? []).map((r) => r.player_key.toLowerCase()));
  } catch {
    return new Set();
  }
}

export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const url = new URL(req.url);
  const variant = url.searchParams.get("variant") === "b" ? "b" : "a";
  const demo = url.searchParams.get("demo"); // "1" sample, "big" 12-player stress test

  const fontsP = loadPosterFonts();
  let game: HistoricalGame | null;
  let settled: Set<string>;
  if (demo === "1" || demo === "big") {
    ({ game, settled } = demoGame(demo === "big"));
  } else {
    [game, settled] = await Promise.all([fetchGameForOg(id).catch(() => null), loadSettled(id)]);
  }
  if (!game || game.players.length === 0) return new Response("Not found", { status: 404 });

  const r = computePosterResult(game, settled);
  const [fonts, rows] = await Promise.all([fontsP, fetchPlayerRows()]);
  const avatars = await loadAvatars(rows, game.players.map((p) => p.name));
  const date = (formatGameDate(game.playedAt ?? game.date, { weekday: true, year: false }) || game.date).toUpperCase();
  const data: Data = { r, avatars, date };

  return new ImageResponse(variant === "b" ? <VariantB {...data} /> : <VariantA {...data} />, {
    width: W,
    height: H,
    ...(fonts.length ? { fonts } : {}),
    headers: { "Cache-Control": "no-store" },
  });
}
