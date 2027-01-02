"use client";

// Your metal card. Drag to tilt it, tap to turn it over and see how people pay you.

import { useEffect, useRef, useState, type CSSProperties, type PointerEvent } from "react";
import Link from "@/lib/groups/nav";
import { Brass } from "@/components/icons";
import { optimizedAvatarSrc } from "@/components/PlayerAvatar";
import { wobble } from "@/components/vault/wobble";
import { formatMoneyPence } from "@/lib/money";
import css from "./me.module.css";

const Logo = () => (
  <svg viewBox="0 0 100 100" aria-hidden="true" className={`${css.logo} fill-none stroke-[#7DFF62] stroke-[4] drop-shadow-[0_0_5px_#39FF14]`}>
    <circle cx="50" cy="50" r="44" />
    <circle cx="50" cy="50" r="28" />
    <path d="M50 6v11M50 83v11M6 50h11M83 50h11M19 19l8 8M73 73l8 8M81 19l-8 8M27 73l-8 8" />
    <path className="fill-[#7DFF62] stroke-none" d="M50 32c-5 8-15 12-15 21 0 9 10 10 13 5-1 5-3 8-5 10h14c-2-2-4-5-5-10 3 5 13 4 13-5 0-9-10-13-15-21z" />
  </svg>
);

const tilt = (card: HTMLElement | null, x: number, y: number) => {
  card?.style.setProperty("--ry", `${x}deg`);
  card?.style.setProperty("--rx", `${y}deg`);
};

export default function MeCard({ name, avatarUrl, memberSince, photoHref, year, monzo, paypal }: {
  name: string;
  avatarUrl: string | null;
  memberSince: string;
  photoHref: string;
  /** What they've made in the latest year with a night in it. Null until it's known, or if they've not played. */
  year: { label: string; pence: number } | null;
  monzo: string;
  paypal: string;
}) {
  const [over, setOver] = useState(false);
  const card = useRef<HTMLButtonElement>(null);
  const from = useRef<{ x: number; y: number } | null>(null);
  const moved = useRef(false);

  const still = useRef<() => void>(undefined);

  useEffect(() => {
    const el = card.current!;
    still.current = wobble(el, (x) => tilt(el, x * 20, 0));
    return () => still.current?.();
  }, []);

  const onMove = (e: PointerEvent) => {
    if (!from.current) return;
    const x = e.clientX - from.current.x;
    const y = e.clientY - from.current.y;
    if (Math.hypot(x, y) > 6) moved.current = true;
    if (!moved.current || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    card.current?.setAttribute("data-held", "");
    tilt(card.current, Math.max(-28, Math.min(28, x / 4)), Math.max(-18, Math.min(18, -y / 4)));
  };
  const letGo = () => {
    from.current = null;
    card.current?.removeAttribute("data-held");
    tilt(card.current, 0, 0);
  };
  const big = (words: string, most: number) => ({ fontSize: `calc(${Math.min(most, Math.floor(262 / Math.max(1, words.length)))} * var(--u))` }) as CSSProperties;

  return (
    <div className={css.box}>
      <div className={css.stand}>
        {/* eslint-disable-next-line @next/next/no-img-element -- the scene itself, at its own size */}
        <img src="/vault/me/card.webp" alt="" fetchPriority="high" />
        <h1>Me</h1>
        <div className={css.holder}>
          <button
            ref={card}
            type="button"
            className={css.card}
            data-over={over || undefined}
            aria-pressed={over}
            aria-label={over ? "Your card, turned over. Tap to turn it back" : "Your card. Tap to see how people pay you"}
            onPointerDown={(e) => { still.current?.(); from.current = { x: e.clientX, y: e.clientY }; moved.current = false; e.currentTarget.setPointerCapture(e.pointerId); }}
            onPointerMove={onMove}
            onPointerUp={letGo}
            onPointerCancel={letGo}
            onClick={() => { still.current?.(); if (!moved.current) setOver((o) => !o); moved.current = false; }}
          >
            <span className={css.side}>
              {avatarUrl ? (
                /* eslint-disable-next-line @next/next/no-img-element -- sized by the image helper */
                <img {...optimizedAvatarSrc(avatarUrl, 256)} alt="" draggable={false} className={css.photo} />
              ) : (
                <span className={css.photo}>{name.charAt(0).toUpperCase()}</span>
              )}
              <Logo />
              <span className={css.words}>
                <b style={big(name, 34)}>{name}</b>
                <small>Member since {memberSince}</small>
                {year && <i className={year.pence < 0 ? "text-[#FF6F61]" : "text-[#7DFF62]"}>{formatMoneyPence(year.pence, { signed: true })} <small className="!m-0 !inline">{year.label}</small></i>}
              </span>
            </span>
            <span className={css.side} data-back="" aria-hidden={!over}>
              <Logo />
              <b className="block pr-16 text-[22px] font-bold leading-tight [overflow-wrap:anywhere]">Pay {name}</b>
              <span className="mt-4 block space-y-1.5 text-[15px] font-semibold leading-snug [overflow-wrap:anywhere]">
                {monzo && <span className="block"><span className="text-[#C9C4B8]">Monzo</span> monzo.me/{monzo}</span>}
                {paypal && <span className="block"><span className="text-[#C9C4B8]">PayPal</span> paypal.me/{paypal}</span>}
                <span className="block font-medium text-[#C9C4B8]">{monzo || paypal ? "Anyone who owes you gets a button for this." : "Add your Monzo or PayPal under Getting paid, and people can pay you with a tap."}</span>
              </span>
            </span>
          </button>
          <Link href={photoHref} aria-label={avatarUrl ? "Change your photo" : "Add a photo"} className={css.camera} data-away={over || undefined}>
            <span className="grid size-9 place-items-center rounded-full bg-black/75"><Brass name="camera" size={20} /></span>
          </Link>
        </div>
        <p className={css.hint}>Drag to tilt it. Tap to turn it over.</p>
      </div>
    </div>
  );
}
