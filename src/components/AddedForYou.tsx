import { MessageCirclePlus } from "@/components/icons";

/** Under a player's own buttons when a host answered for them (5.10). */
export default function AddedForYou({ host, className = "" }: { host: string; className?: string }) {
  return (
    <p className={`flex items-start gap-2 text-sm font-semibold leading-snug text-white/75 ${className}`}>
      <MessageCirclePlus size={16} strokeWidth={2.5} className="mt-0.5 shrink-0 text-cyan-400" aria-hidden="true" />
      <span>{host.charAt(0).toUpperCase() + host.slice(1)} added this for you. Tap another answer if it&apos;s not right.</span>
    </p>
  );
}
