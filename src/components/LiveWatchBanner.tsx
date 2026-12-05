"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { AnimatePresence, motion } from "framer-motion";
import { ChevronRight, Eye } from "lucide-react";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";
import { isAdminDb } from "@/lib/auth";
import { useWatchableLiveGameId } from "@/lib/live-spectator";

// Dashboard banner shown to players (not the admin, who has "Join Live
// Game" to resume hosting) while a game is running: one tap to the
// read-only live view. Self-suppresses when nothing is live.
export default function LiveWatchBanner() {
  const gameId = useWatchableLiveGameId();
  const [admin, setAdmin] = useState<boolean | null>(null);

  useEffect(() => {
    const client = createSupabaseBrowserClient();
    let cancelled = false;
    const check = async () => {
      const { data } = await client.auth.getSession();
      const email = data.session?.user.email;
      const res = email ? await isAdminDb(client, email) : false;
      if (!cancelled) setAdmin(res);
    };
    void check();
    const { data: auth } = client.auth.onAuthStateChange((event) => {
      if (event === "SIGNED_IN" || event === "SIGNED_OUT") void check();
    });
    return () => {
      cancelled = true;
      auth.subscription.unsubscribe();
    };
  }, []);

  const show = !!gameId && admin === false;

  return (
    <AnimatePresence initial={false}>
      {show && (
        <motion.div
          key="live-watch"
          initial={{ opacity: 0, y: -8, height: 0 }}
          animate={{ opacity: 1, y: 0, height: "auto" }}
          exit={{ opacity: 0, y: -8, height: 0 }}
          transition={{ duration: 0.35, ease: "easeOut" }}
          className="overflow-hidden"
        >
          <Link
            href={`/games/${gameId}/watch`}
            className="group mt-3 flex items-center gap-3 rounded-2xl border border-red-500/30 bg-red-500/[0.07] backdrop-blur-xl px-4 py-3 hover:border-red-500/60 hover:bg-red-500/[0.12] hover:shadow-[0_0_20px_rgba(239,68,68,0.25)] transition-all"
          >
            <span className="relative flex h-2.5 w-2.5 shrink-0" aria-hidden>
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-red-400 opacity-75" />
              <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-red-500" />
            </span>
            <div className="flex-1 min-w-0">
              <p className="text-sm md:text-base font-black tracking-widest uppercase text-red-400">
                Game on now
              </p>
              <p className="text-xs md:text-sm text-white/50 truncate">
                Stacks, rebuys, busts and the blind clock, live.
              </p>
            </div>
            <span className="inline-flex items-center gap-1.5 text-xs md:text-sm font-bold tracking-widest uppercase text-white/70 group-hover:text-white transition-colors shrink-0">
              <Eye size={14} /> Watch <ChevronRight size={14} />
            </span>
          </Link>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
