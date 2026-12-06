"use client";

// Admin hub list of "I've paid" claims waiting for the host to confirm.

import Link from "next/link";
import { HandCoins, ChevronRight } from "lucide-react";
import PaymentClaimControl from "@/components/PaymentClaimControl";
import { type PaymentClaim } from "@/lib/payment-claims";
import { formatCurrency } from "@/lib/format";

export type PendingClaimView = PaymentClaim & { gameLabel: string };

export default function PendingPaymentClaims({ claims }: { claims: PendingClaimView[] }) {
  return (
    <section className="mb-8 animate-fade-up">
      <h2 className="text-[11px] font-black tracking-widest uppercase text-white/40 mb-3 flex items-center gap-2">
        Payments to confirm
        {claims.length > 0 && (
          <span className="inline-flex items-center justify-center min-w-5 h-5 px-1.5 rounded-full bg-amber-400/15 border border-amber-400/40 text-amber-300 text-[10px]">
            {claims.length}
          </span>
        )}
      </h2>
      {claims.length === 0 ? (
        <p className="text-sm text-white/40 bg-white/[0.03] border border-dashed border-white/10 rounded-2xl px-4 py-5 text-center">
          No payment claims waiting. When someone taps &ldquo;I&apos;ve paid&rdquo; it shows up here.
        </p>
      ) : (
        <ul className="flex flex-col gap-2.5">
          {claims.map((c) => (
            <li
              key={c.id}
              className="bg-white/5 backdrop-blur-xl border border-amber-400/25 rounded-2xl p-4 flex items-center gap-4 flex-wrap hover:border-amber-400/50 hover:shadow-[0_0_20px_rgba(251,191,36,0.12)] transition-[border-color,box-shadow]"
            >
              <span className="p-2.5 rounded-xl border text-amber-300 bg-amber-400/10 border-amber-400/25 shrink-0">
                <HandCoins size={20} aria-hidden="true" />
              </span>
              <div className="flex-1 min-w-[10rem]">
                <p className="text-base font-black tracking-wide">
                  {c.playerName}{" "}
                  <span className="text-[#39FF14] tabular-nums">{formatCurrency(c.amountPence / 100)}</span>
                </p>
                <Link
                  href={`/games/history/${encodeURIComponent(c.gameId)}`}
                  className="inline-flex items-center gap-0.5 text-sm text-white/50 hover:text-[#39FF14] transition-colors"
                >
                  {c.gameLabel}
                  <ChevronRight size={14} aria-hidden="true" />
                </Link>
              </div>
              <PaymentClaimControl
                gameId={c.gameId}
                playerName={c.playerName}
                amountPence={c.amountPence}
                initialClaim={c}
                viewerOwnsRow={false}
                isAdmin
                initialSettled={false}
                size="md"
              />
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
