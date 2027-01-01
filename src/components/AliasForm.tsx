"use client";

import { useState } from "react";
import { useRouter } from "@/lib/groups/nav";
import { ArrowRight, GitMerge, Loader2 } from "@/components/icons";
import { addAlias } from "@/lib/aliases-db";
import { toast } from "sonner";
import { plainError } from "@/lib/plain-error";
import PlayerAvatar from "@/components/PlayerAvatar";

export type NameChoice = { name: string; photo: string | null; nights: number };

const nightsWords = (n: number) => (n === 0 ? "Never played" : n === 1 ? "1 night" : `${n} nights`);

/** Two taps on names the app already knows, so a slip of the thumb can't join somebody to a player who doesn't exist. */
export default function AliasForm({ names }: { names: NameChoice[] }) {
  const [wrong, setWrong] = useState<NameChoice | null>(null);
  const [right, setRight] = useState<NameChoice | null>(null);
  const [pending, setPending] = useState(false);
  const router = useRouter();

  const submit = async () => {
    if (pending || !wrong || !right) return;
    setPending(true);
    try {
      await addAlias(wrong.name, right.name);
      toast.success(`${wrong.name} now counts as ${right.name}.`);
      setWrong(null);
      setRight(null);
      router.refresh();
    } catch (err) {
      toast.error(plainError(err, "Couldn't join them up."));
    } finally {
      setPending(false);
    }
  };

  // The odd one out has usually played the least, and the real player the most.
  const fewestFirst = [...names].sort((a, b) => a.nights - b.nights || a.name.localeCompare(b.name));
  const mostFirst = names.filter((n) => n.name !== wrong?.name).sort((a, b) => b.nights - a.nights || a.name.localeCompare(b.name));

  return (
    <section className="bg-white/5 border border-white/10 rounded-2xl p-4 md:p-5" aria-label="Join two names">
      <Picker
        title="Which name is wrong?"
        choices={fewestFirst}
        chosen={wrong}
        onChoose={setWrong}
        onChange={() => {
          setWrong(null);
          setRight(null);
        }}
      />

      {wrong && (
        <div className="mt-5 border-t border-white/10 pt-5">
          <Picker title="Who is it really?" choices={mostFirst} chosen={right} onChoose={setRight} onChange={() => setRight(null)} />
        </div>
      )}

      {wrong && right && (
        <div className="mt-5 border-t border-white/10 pt-5">
          <p className="flex min-w-0 flex-wrap items-center gap-x-2 text-lg font-black leading-tight">
            <span className="break-words text-white/60 line-through decoration-2">{wrong.name}</span>
            <ArrowRight size={18} className="shrink-0 text-purple-300" aria-label="becomes" />
            <span className="break-words text-white">{right.name}</span>
          </p>
          <p className="mt-1.5 text-[15px] text-white/70">
            {wrong.nights > 0
              ? `${wrong.nights === 1 ? "The night" : `All ${wrong.nights} nights`} played as ${wrong.name} will count for ${right.name}. You can undo it.`
              : `Anything saved as ${wrong.name} will count for ${right.name}. You can undo it.`}
          </p>
          <button
            type="button"
            onClick={submit}
            disabled={pending}
            className="mt-4 inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-xl border border-purple-400/50 bg-purple-400/20 px-5 text-base font-black text-purple-100 transition-colors hover:bg-purple-400/30 disabled:opacity-60 sm:w-auto"
          >
            {pending ? <Loader2 size={18} className="animate-spin" aria-hidden="true" /> : <GitMerge size={18} aria-hidden="true" />}
            Join them up
          </button>
        </div>
      )}
    </section>
  );
}

function Picker({
  title,
  choices,
  chosen,
  onChoose,
  onChange,
}: {
  title: string;
  choices: NameChoice[];
  chosen: NameChoice | null;
  onChoose: (c: NameChoice) => void;
  onChange: () => void;
}) {
  if (chosen) {
    return (
      <div className="flex items-center gap-3">
        <PlayerAvatar name={chosen.name} avatarUrl={chosen.photo} size={44} className="shrink-0 rounded-full border-2 border-purple-400/60" />
        <div className="min-w-0 flex-1">
          <p className="text-sm font-bold text-white/70">{title}</p>
          <p className="truncate text-base font-black text-white">{chosen.name}</p>
        </div>
        <button
          type="button"
          onClick={onChange}
          className="min-h-11 shrink-0 rounded-xl border border-white/15 bg-white/5 px-4 text-sm font-bold text-white/80 transition-colors hover:border-white/30 hover:text-white"
        >
          Change
        </button>
      </div>
    );
  }
  return (
    <>
      <h2 className="text-lg font-black tracking-tight text-white">{title}</h2>
      <ul className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-4">
        {choices.map((c) => (
          <li key={c.name} className="min-w-0">
            <button
              type="button"
              onClick={() => onChoose(c)}
              className="flex min-h-14 w-full min-w-0 items-center gap-2.5 rounded-xl border border-white/10 bg-black/30 px-2.5 py-2 text-left transition-colors hover:border-purple-400/60 hover:bg-purple-400/10"
            >
              <PlayerAvatar name={c.name} avatarUrl={c.photo} size={36} festiveHat="none" className="shrink-0 rounded-full border border-white/20" />
              <span className="min-w-0">
                <span className="block truncate text-[15px] font-bold text-white">{c.name}</span>
                <span className="block truncate text-xs text-white/60">{nightsWords(c.nights)}</span>
              </span>
            </button>
          </li>
        ))}
      </ul>
    </>
  );
}
