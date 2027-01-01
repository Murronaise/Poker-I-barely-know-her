"use client";

// The host's six boxes. A tap opens a box and its jobs are listed underneath; which one's open is kept
// in the page's address, so coming back from a job finds the same box open.

import Image from "next/image";
import { useRef, useState, useSyncExternalStore, type CSSProperties, type ReactNode } from "react";
import { Brass, Search, X } from "@/components/icons";
import Row, { Heading, type RowTone } from "@/components/vault/Row";
import { FIELD } from "@/components/vault/kit";
import css from "./cabinet.module.css";

export type Job = {
  title: string;
  icon: string;
  detail: string;
  href: string;
  end?: string;
  tone?: RowTone;
  /** A file to save, not a page. */
  download?: boolean;
  /** Drawn in place of the row, for one that opens where it is. */
  instead?: ReactNode;
};
export type Box = { id: string; title: string; icon: string; object: string; line: string; tone: RowTone; jobs: Job[] };

const watchHash = (cb: () => void) => {
  window.addEventListener("hashchange", cb);
  return () => window.removeEventListener("hashchange", cb);
};

function Jobs({ jobs }: { jobs: Job[] }) {
  return jobs.map(({ instead, download, ...job }) =>
    instead ? <div key={job.title}>{instead}</div> : <Row key={job.title} {...job} {...(download ? { download: true, prefetch: false } : {})} />,
  );
}

export default function HostCabinet({ boxes, children }: { boxes: Box[]; /** What's under the boxes while they're all shut. */ children: ReactNode }) {
  const [find, setFind] = useState<string | null>(null);
  const openId = useSyncExternalStore(watchHash, () => window.location.hash.slice(1), () => "");
  const inside = useRef<HTMLElement>(null);
  const open = boxes.find((b) => b.id === openId);

  const show = (id: string) => {
    window.history.replaceState(null, "", window.location.pathname + (id ? `#${id}` : ""));
    window.dispatchEvent(new HashChangeEvent("hashchange"));
    if (id) requestAnimationFrame(() => inside.current?.scrollIntoView({ block: "nearest" }));
  };

  const words = find?.trim().toLowerCase() ?? "";
  const found = boxes.map((b) => ({ ...b, jobs: b.jobs.filter((j) => `${b.title} ${j.title} ${j.detail}`.toLowerCase().includes(words)) })).filter((b) => b.jobs.length > 0);

  return (
    <>
      <div className="flex items-center justify-between gap-3 px-5 pb-3">
        <h1 className="text-[26px] font-bold leading-tight">Host tools</h1>
        <button type="button" onClick={() => setFind(find === null ? "" : null)} aria-expanded={find !== null} className="inline-flex min-h-11 items-center gap-1.5 text-[15px] font-semibold text-white">
          {find === null ? <><Brass name="search" size={24} /> Find</> : <><X size={18} aria-hidden="true" /> Close</>}
        </button>
      </div>

      {find !== null ? (
        <div className="px-5">
          <label className="relative block">
            <span className="sr-only">What are you after?</span>
            <Search size={18} aria-hidden="true" className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2" />
            <input type="search" autoFocus autoComplete="off" value={find} onChange={(e) => setFind(e.target.value)} placeholder="What are you after?" className={`${FIELD} pl-11`} />
          </label>
          {found.length === 0 && <p className="pt-6 text-[17px] text-[#C9C4B8]" role="status">Nothing called that. Try another word.</p>}
          {found.map((b) => (
            <section key={b.id} className="pt-6">
              <Heading>{b.title}</Heading>
              <Jobs jobs={b.jobs} />
            </section>
          ))}
        </div>
      ) : (
        <>
          <div className={css.wall}>
            <div className={css.cabinet}>
              {boxes.map((b, i) => {
                const at = { "--x": `calc(${9 + 197 * (i % 2)} * var(--u))`, "--y": `calc(${16 + 111 * Math.floor(i / 2)} * var(--u))` } as CSSProperties;
                return (
                  <button key={b.id} type="button" aria-expanded={open === b} aria-controls="host-box" onClick={() => show(open === b ? "" : b.id)} className={css.box} style={{ ...at, left: "var(--x)", top: "var(--y)" }}>
                    <Image src={`/vault/obj/${b.object}.webp`} alt="" width={240} height={240} unoptimized />
                    <span className={css.door}>
                      <span className={css.name} data-long={b.title.length > 9 || undefined}>
                        <Brass name={b.icon} />
                        {b.title}
                      </span>
                      <span className={css.line} data-tone={b.tone}>{b.line}</span>
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
          <section id="host-box" ref={inside} className="scroll-mb-28 px-5 pt-5">
            {open ? (
              <>
                <div className="flex items-center justify-between gap-3">
                  <Heading>{open.title}</Heading>
                  <button type="button" onClick={() => show("")} className="min-h-11 px-1 text-[15px] font-semibold text-[#7DFF62]">Shut the box</button>
                </div>
                <Jobs jobs={open.jobs} />
              </>
            ) : (
              children
            )}
          </section>
        </>
      )}
    </>
  );
}
