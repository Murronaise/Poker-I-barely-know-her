"use client";

// Put a finished night right: its date and details, who played, and everyone's
// money. It only saves when what came out matches what went in. With no `game`,
// it adds a night from before the app instead.

import { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { motion, useReducedMotion } from "framer-motion";
import { Plus, X } from "lucide-react";
import { toast } from "sonner";
import { recordAudit } from "@/lib/audit-log";
import { formatDuration, formatGameDate, gameDateKey } from "@/lib/format";
import { clearGameStoreCache } from "@/lib/game-store";
import { updateGameAndPlayers } from "@/lib/games-db";
import { DEFAULT_VENUE } from "@/lib/local-store";
import { oldNightId } from "@/lib/old-night";
import { refreshSharedDataSafely } from "@/lib/refresh-shared-data";
import type { HistoricalGame } from "@/lib/historical-games";
import { patchGame } from "@/lib/local-store";
import { plainError } from "@/lib/plain-error";
import { formatMoneyPence } from "@/lib/money";
import { penceFromText } from "@/lib/side-pots";
import { nameList } from "@/lib/winner-words";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";
import { askToConfirm } from "@/components/ConfirmDialog";
import PlayerAvatar from "@/components/PlayerAvatar";

const BOXES = [
  { key: "buyIn", label: "In" },
  { key: "cashOut", label: "Out" },
  { key: "food", label: "Food" },
] as const;
type Box = (typeof BOXES)[number]["key"];
type Row = { name: string; guest?: boolean } & Record<Box, string>;

/** What's in a box, in pence. Empty is nothing; null isn't an amount. */
const pence = (text: string) => (text.trim() === "" ? 0 : penceFromText(text));
const typed = (pounds: number) => (pounds ? pounds.toFixed(2).replace(/\.00$/, "") : "");

const LABEL = "mb-1.5 block text-sm font-bold text-white/70";
const FIELD =
  "min-h-12 w-full min-w-0 rounded-xl border border-white/10 bg-black/40 px-3 text-base text-white focus:border-cyan-400 focus:outline-none focus:ring-1 focus:ring-cyan-400";

const NOBODY = new Set<string>();

export default function EditNightSheet({
  game,
  paid = NOBODY,
  onClose,
  onSaved,
}: {
  /** The night to put right, or null to add an old one. */
  game: HistoricalGame | null;
  /** Players on this night already ticked as paid, lower case. */
  paid?: Set<string>;
  onClose: () => void;
  onSaved: () => void;
}) {
  const reduceMotion = !!useReducedMotion();
  const [start] = useState(() => ({
    details: game
      ? { date: gameDateKey(game.date), duration: game.duration, blinds: game.blinds, location: game.location }
      : { date: "", duration: "", blinds: "", location: DEFAULT_VENUE },
    rows: (game?.players ?? []).map(
      (p): Row => ({ name: p.name, guest: p.guest, buyIn: typed(p.buyIn), cashOut: typed(p.cashOut), food: typed(p.food) }),
    ),
  }));
  const [details, setDetails] = useState(start.details);
  const [rows, setRows] = useState(start.rows);
  const [adding, setAdding] = useState("");
  const [paidUp, setPaidUp] = useState(true);
  const [newId, setNewId] = useState(oldNightId);
  const [another, setAnother] = useState(0);
  const [saving, setSaving] = useState(false);
  const [everyone, setEveryone] = useState<{ name: string; avatar_url: string | null }[]>([]);
  const photos = useMemo(() => new Map(everyone.map((p) => [p.name.toLowerCase(), p.avatar_url])), [everyone]);

  useEffect(() => {
    let cancelled = false;
    void createSupabaseBrowserClient()
      .from("players")
      .select("name, avatar_url")
      .then(({ data }) => {
        if (!cancelled && data) setEveryone([...data].sort((a, b) => a.name.localeCompare(b.name)));
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const changed = JSON.stringify({ details, rows }) !== JSON.stringify(start);
  const close = async () => {
    if (saving) return;
    if (
      changed &&
      !(await askToConfirm({
        title: "Leave without saving?",
        body: game ? "What you've changed on this night will be lost." : "This night hasn't been added yet.",
        confirmLabel: "Leave",
        cancelLabel: game ? "Keep editing" : "Keep going",
        tone: "danger",
      }))
    )
      return;
    onClose();
  };
  const closeRef = useRef(close);
  useEffect(() => {
    closeRef.current = close;
  });
  const panel = useRef<HTMLDivElement>(null);
  const scroller = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (another > 0) scroller.current?.scrollTo({ top: 0, behavior: "smooth" });
  }, [another]);
  useEffect(() => {
    const opener = document.activeElement as HTMLElement | null;
    panel.current?.focus({ preventScroll: true });
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") void closeRef.current();
    };
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("keydown", onKey);
      opener?.focus?.({ preventScroll: true });
    };
  }, []);

  const total = (box: Box) => rows.reduce((sum, r) => sum + (pence(r[box]) ?? 0), 0);
  const [wentIn, cameOut, food] = [total("buyIn"), total("cashOut"), total("food")];
  const off = cameOut - wentIn;
  // A night that never balanced can still have its date put right.
  const moneyTouched = JSON.stringify(rows) !== JSON.stringify(start.rows);
  const badBox = rows.some((r) => BOXES.some((b) => pence(r[b.key]) === null));
  const today = gameDateKey(new Date());
  const problem = badBox
    ? "One of the amounts doesn't look right."
    : rows.length < 2
      ? "A night needs at least two players."
      : !gameDateKey(details.date)
        ? "Pick the date it was played."
        : !game && gameDateKey(details.date) > today
          ? "That date hasn't happened yet."
        : !game && wentIn === 0
          ? "Put in what everyone paid and left with."
        : off !== 0 && moneyTouched
          ? `${formatMoneyPence(Math.abs(off))} ${off > 0 ? "more came out than went in" : "of what went in is missing from Out"}.`
          : adding.trim()
            ? `Tap Add to put ${adding.trim()} on this night, or clear the box.`
            : null;
  const ticked = rows.filter((r) => paid.has(r.name.toLowerCase())).map((r) => r.name);

  const change = (name: string, box: Box, text: string) =>
    setRows((list) => list.map((r) => (r.name === name ? { ...r, [box]: text } : r)));

  const add = () => {
    const name = adding.trim();
    if (!name) return;
    if (rows.some((r) => r.name.toLowerCase() === name.toLowerCase())) {
      toast.error(`${name} is already on this night.`);
      return;
    }
    // Use the name as it's already spelt, so nobody ends up as two people.
    const known = everyone.find((p) => p.name.toLowerCase() === name.toLowerCase())?.name;
    setRows((list) => [...list, { name: known ?? name, guest: !game && !known ? true : undefined, buyIn: "", cashOut: "", food: "" }]);
    setAdding("");
  };

  type Players = { name: string; buyIn: number; cashOut: number; food: number; guest?: boolean }[];
  const addNight = async (players: Players, sure: boolean): Promise<void> => {
    try {
      const res = await fetch("/api/admin/old-nights", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...details, id: newId, players, paidUp, sure }),
      });
      const answer = (await res.json()) as { ok: boolean; error?: string; sameDay?: boolean };
      if (answer.sameDay) {
        const both = await askToConfirm({
          title: `Add a second night on ${formatGameDate(details.date)}?`,
          body: "There's already one on that date.",
          confirmLabel: "Add it anyway",
          cancelLabel: "Check the date",
        });
        if (both) return await addNight(players, true);
        setSaving(false);
        return;
      }
      if (!answer.ok) {
        toast.error(answer.error ?? "That didn't save. Try again.");
        setSaving(false);
        return;
      }
      void recordAudit("game", newId, "add_old", { ...details, players, paidUp });
      clearGameStoreCache();
      await refreshSharedDataSafely();
      toast.success(`${formatGameDate(details.date)} added.`);
      // Straight on to the next one, with the same people: it's rarely just one night.
      setNewId(oldNightId());
      setDetails((d) => ({ ...d, date: "", duration: "" }));
      setRows((list) => list.filter((r) => !r.guest).map((r) => ({ ...r, buyIn: "", cashOut: "", food: "" })));
      setAnother((n) => n + 1);
      setSaving(false);
      onSaved();
    } catch (err) {
      console.error("Couldn't add the night", err);
      toast.error("That didn't save. Check your signal and try again.");
      setSaving(false);
    }
  };

  const save = async () => {
    if (problem || saving) return;
    setSaving(true);
    const pounds = (text: string) => (pence(text) ?? 0) / 100;
    const players = rows.map((r) => ({
      name: r.name,
      buyIn: pounds(r.buyIn),
      cashOut: pounds(r.cashOut),
      food: pounds(r.food),
      guest: r.guest,
    }));
    if (!game) return void (await addNight(players, false));
    try {
      await updateGameAndPlayers(createSupabaseBrowserClient(), game.id, { ...details, players });
      // Keep this phone's own copy in step.
      patchGame(game.id, { ...details, date: formatGameDate(details.date), totalPot: wentIn / 100 });
      void recordAudit("game", game.id, "edit", { ...details, players });
      clearGameStoreCache();
      toast.success("Night updated.");
      onSaved();
    } catch (err) {
      console.error("Failed to update game in database", err);
      toast.error(plainError(err, "That didn't save. Check your signal and try again."));
      setSaving(false);
    }
  };

  return createPortal(
    <motion.div
      role="dialog"
      aria-modal="true"
      aria-label={game ? "Edit this night" : "Add an old night"}
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      className="fixed inset-0 z-[100] flex items-end justify-center bg-black/80 backdrop-blur-md md:items-center md:p-6"
      onClick={() => void close()}
    >
      <motion.div
        ref={panel}
        tabIndex={-1}
        initial={reduceMotion ? false : { y: 40 }}
        animate={{ y: 0 }}
        exit={reduceMotion ? undefined : { y: 40 }}
        transition={{ type: "spring", damping: 28, stiffness: 320 }}
        onClick={(e) => e.stopPropagation()}
        className="flex max-h-[94%] w-full flex-col overflow-hidden rounded-t-3xl border border-b-0 border-white/15 bg-[radial-gradient(circle_at_80%_0%,rgba(34,211,238,0.12),transparent_45%),#0E1117] shadow-[0_0_50px_rgba(0,0,0,0.6)] outline-none md:max-h-full md:max-w-xl md:rounded-3xl md:border-b"
      >
        <div className="flex shrink-0 items-center pb-1 pl-4 pr-1.5 pt-2">
          <h2 className="mr-auto text-xl font-black tracking-tight">{game ? "Edit this night" : "Add an old night"}</h2>
          <button
            type="button"
            onClick={() => void close()}
            aria-label="Close"
            className="inline-flex h-11 w-11 items-center justify-center rounded-full text-white/60 transition-colors hover:bg-white/10 hover:text-white"
          >
            <X size={20} />
          </button>
        </div>

        <div ref={scroller} className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 pb-5">
          {!game && (
            <p className="mb-3 text-[15px] leading-snug text-white/70">
              {another > 0 ? `${another} added. Pick the next date, or close this when you're done.` : "From before the app, or one that never got saved. It counts in everyone's stats."}
            </p>
          )}
          <div className="grid grid-cols-[1.2fr_1fr] gap-3 max-[359px]:grid-cols-[1.45fr_1fr] max-[359px]:gap-2">
            {(
              [
                { key: "date", label: "Date", type: "date" },
                { key: "duration", label: "How long", type: "text" },
                { key: "blinds", label: "Blinds", type: "text" },
                { key: "location", label: "Where", type: "text" },
              ] as const
            ).map((f) => (
              <label key={f.key} className="min-w-0">
                <span className={LABEL}>{f.label}</span>
                <input
                  type={f.type}
                  max={f.key === "date" && !game ? today : undefined}
                  placeholder={game ? undefined : f.key === "duration" ? "Not sure" : f.key === "blinds" ? "Not sure" : undefined}
                  value={details[f.key]}
                  onChange={(e) => setDetails((d) => ({ ...d, [f.key]: e.target.value }))}
                  onBlur={f.key === "duration" ? () => setDetails((d) => ({ ...d, duration: formatDuration(d.duration) })) : undefined}
                  className={FIELD}
                />
              </label>
            ))}
          </div>

          <h3 className="mb-2 mt-5 text-base font-black tracking-tight">Who played</h3>
          {!game && (
            <div className="mb-3 flex flex-wrap gap-2">
              {everyone
                .filter((p) => !rows.some((r) => r.name.toLowerCase() === p.name.toLowerCase()))
                .map((p) => (
                  <button
                    key={p.name}
                    type="button"
                    onClick={() => setRows((list) => [...list, { name: p.name, buyIn: "", cashOut: "", food: "" }])}
                    className="inline-flex min-h-11 items-center gap-1.5 rounded-full border border-white/15 bg-white/5 pl-1.5 pr-3.5 text-[15px] font-bold text-white/85 transition-colors hover:border-cyan-400/50"
                  >
                    <PlayerAvatar name={p.name} avatarUrl={p.avatar_url} size={30} /> {p.name}
                  </button>
                ))}
            </div>
          )}
          {ticked.length > 0 && (
            <p className="mb-3 rounded-xl border border-amber-400/35 bg-amber-400/10 px-3 py-2.5 text-[15px] leading-snug text-white/85">
              <b className="font-black text-amber-300">
                {ticked.length === rows.length ? "Everyone" : nameList(ticked)}{" "}
                {ticked.length === 1 || ticked.length === rows.length ? "is" : "are"} already ticked as paid.
              </b>{" "}
              If this changes what they owe, the night&apos;s Payments tab shows the difference.
            </p>
          )}
          <ul className="space-y-2">
            {rows.map((r) => {
              const net = (pence(r.cashOut) ?? 0) - (pence(r.buyIn) ?? 0);
              return (
                <li key={r.name} className="rounded-2xl border border-white/10 bg-white/[0.04] p-3">
                  <div className="mb-2 flex items-center gap-2.5">
                    <PlayerAvatar name={r.name} avatarUrl={photos.get(r.name.toLowerCase())} size={34} className="shrink-0 rounded-full" />
                    <span className="min-w-0 truncate text-base font-black">{r.name}</span>
                    {r.guest && <span className="shrink-0 text-sm font-bold text-cyan-300">Guest</span>}
                    <span className={`ml-auto shrink-0 text-base font-black tabular-nums ${net > 0 ? "text-[#39FF14]" : net < 0 ? "text-red-400" : "text-white/60"}`}>
                      {formatMoneyPence(net, { signed: true })}
                    </span>
                    <button
                      type="button"
                      onClick={() => setRows((list) => list.filter((x) => x.name !== r.name))}
                      aria-label={`Take ${r.name} off this night`}
                      className="-mr-2 inline-flex h-11 w-10 shrink-0 items-center justify-center rounded-lg text-white/55 transition-colors hover:bg-white/5 hover:text-red-400"
                    >
                      <X size={17} />
                    </button>
                  </div>
                  <div className="grid grid-cols-3 gap-2 max-[359px]:gap-1.5">
                    {BOXES.map((b) => {
                      const wrong = pence(r[b.key]) === null;
                      return (
                        <label key={b.key} className="min-w-0">
                          <span className="mb-1 block text-sm font-bold text-white/65">{b.label}</span>
                          <span className="relative block">
                            <span className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-base text-white/55 max-[359px]:left-2">£</span>
                            <input
                              type="text"
                              inputMode="decimal"
                              autoComplete="off"
                              aria-label={`${b.label} for ${r.name}`}
                              aria-invalid={wrong}
                              value={r[b.key]}
                              placeholder="0"
                              onChange={(e) => change(r.name, b.key, e.target.value)}
                              className={`min-h-11 w-full min-w-0 rounded-xl border bg-black/40 pl-6 pr-1 text-base font-bold tabular-nums max-[359px]:pl-5 max-[359px]:tracking-tight focus:outline-none focus:ring-1 ${
                                wrong ? "border-red-500/70 text-red-400 focus:ring-red-500" : "border-white/10 text-white focus:border-cyan-400 focus:ring-cyan-400"
                              }`}
                            />
                          </span>
                        </label>
                      );
                    })}
                  </div>
                </li>
              );
            })}
          </ul>

          <form
            className="mt-3 flex gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              add();
            }}
          >
            <input
              type="text"
              list="edit-night-players"
              aria-label="Name of a player to add"
              value={adding}
              onChange={(e) => setAdding(e.target.value)}
              placeholder="Someone missing?"
              className={FIELD}
            />
            <datalist id="edit-night-players">
              {everyone
                .filter((p) => !rows.some((r) => r.name.toLowerCase() === p.name.toLowerCase()))
                .map((p) => (
                  <option key={p.name} value={p.name} />
                ))}
            </datalist>
            <button
              type="submit"
              disabled={!adding.trim()}
              className="inline-flex min-h-12 shrink-0 items-center gap-1.5 rounded-xl border border-cyan-400/45 bg-cyan-400/15 px-4 text-[15px] font-bold text-cyan-300 transition-colors hover:bg-cyan-400/25 disabled:border-white/10 disabled:bg-white/5 disabled:text-white/50"
            >
              <Plus size={17} aria-hidden /> Add
            </button>
          </form>
          {!game && (
            <button
              type="button"
              role="switch"
              aria-checked={paidUp}
              onClick={() => setPaidUp((p) => !p)}
              className="mt-4 flex min-h-14 w-full items-center justify-between gap-3 rounded-2xl border border-white/10 bg-white/[0.04] p-3 text-left"
            >
              <span>
                <b className="block text-base">Everyone&apos;s paid up</b>
                <span className="mt-0.5 block text-sm leading-snug text-white/65">
                  {paidUp ? "Nobody will owe anything from it" : "Anyone who lost will show as owing you"}
                </span>
              </span>
              <span aria-hidden className={`relative h-7 w-12 shrink-0 rounded-full border transition-colors ${paidUp ? "border-[#39FF14]/60 bg-[#39FF14]/30" : "border-white/15 bg-white/10"}`}>
                <span className={`absolute top-0.5 h-5.5 w-5.5 rounded-full transition-all ${paidUp ? "left-[1.35rem] bg-[#39FF14]" : "left-0.5 bg-white/50"}`} />
              </span>
            </button>
          )}
        </div>

        <div className="shrink-0 border-t border-white/10 bg-black/40 px-4 pb-[calc(0.9rem+env(safe-area-inset-bottom))] pt-3">
          <p role="status" className={`mb-2.5 text-center text-[15px] font-bold tabular-nums ${problem ? "text-amber-300" : "text-white/70"}`}>
            {problem ?? `${formatMoneyPence(wentIn)} in and out${food ? `, ${formatMoneyPence(food)} of food` : ""}`}
          </p>
          <button
            type="button"
            disabled={saving || !changed || !!problem}
            onClick={() => void save()}
            className="min-h-12 w-full rounded-xl border border-[#39FF14] bg-[#39FF14] px-4 text-base font-black text-black transition-all hover:shadow-[0_0_20px_rgba(57,255,20,0.4)] disabled:border-white/10 disabled:bg-white/5 disabled:text-white/50 disabled:shadow-none"
          >
            {saving ? "Saving" : game ? "Save changes" : "Add this night"}
          </button>
        </div>
      </motion.div>
    </motion.div>,
    document.body,
  );
}
