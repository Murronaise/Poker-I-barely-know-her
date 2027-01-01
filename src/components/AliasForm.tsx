"use client";

import { useState } from "react";
import { useRouter } from "@/lib/groups/nav";
import { ArrowRight, Brass, Loader2 } from "@/components/icons";
import { GO, SMALL } from "@/components/vault/kit";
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
    <section className="pt-2" aria-label="Join two names">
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
        <div className="mt-6">
          <Picker title="Who is it really?" choices={mostFirst} chosen={right} onChoose={setRight} onChange={() => setRight(null)} />
        </div>
      )}

      {wrong && right && (
        <div className="mt-6">
          <p className="flex min-w-0 flex-wrap items-center gap-x-2 text-[19px] font-bold leading-tight">
            <span className="break-words text-[#C9C4B8] line-through decoration-2">{wrong.name}</span>
            <ArrowRight size={18} className="shrink-0 text-[#E8C98F]" aria-label="becomes" />
            <span className="break-words text-white">{right.name}</span>
          </p>
          <p className="mt-1.5 text-[15px] leading-snug text-[#C9C4B8]">
            {wrong.nights > 0
              ? `${wrong.nights === 1 ? "The night" : `All ${wrong.nights} nights`} played as ${wrong.name} will count for ${right.name}. You can undo it.`
              : `Anything saved as ${wrong.name} will count for ${right.name}. You can undo it.`}
          </p>
          <button
            type="button"
            onClick={submit}
            disabled={pending}
            className={`${GO} mt-5 w-full`}
          >
            {pending ? <Loader2 size={18} className="animate-spin" aria-hidden="true" /> : <Brass name="shuffle" size={20} />}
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
        <PlayerAvatar name={chosen.name} avatarUrl={chosen.photo} size={44} className="shrink-0 rounded-full border-2 border-[#E8C98F]" />
        <div className="min-w-0 flex-1">
          <p className="text-[15px] text-[#C9C4B8]">{title}</p>
          <p className="truncate text-[17px] font-bold text-white">{chosen.name}</p>
        </div>
        <button
          type="button"
          onClick={onChange}
          className={SMALL}
        >
          Change
        </button>
      </div>
    );
  }
  return (
    <>
      <h2 className="text-[19px] font-bold leading-tight text-white">{title}</h2>
      <ul className="mt-2 grid grid-cols-2 gap-x-4">
        {choices.map((c) => (
          <li key={c.name} className="min-w-0">
            <button
              type="button"
              onClick={() => onChoose(c)}
              className="flex min-h-14 w-full min-w-0 items-center gap-2.5 border-b border-white/[0.08] py-2 text-left transition-colors hover:bg-white/[0.03]"
            >
              <PlayerAvatar name={c.name} avatarUrl={c.photo} size={36} festiveHat="none" className="shrink-0 rounded-full border border-white/20" />
              <span className="min-w-0">
                <span className="block truncate text-[15px] font-bold text-white">{c.name}</span>
                <span className="block truncate text-[14px] text-[#C9C4B8]">{nightsWords(c.nights)}</span>
              </span>
            </button>
          </li>
        ))}
      </ul>
    </>
  );
}
