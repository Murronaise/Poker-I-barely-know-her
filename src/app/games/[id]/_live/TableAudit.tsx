import { formatSessionTime, type PlayerState } from "./types";
import { formatMoney } from "@/lib/money";

/** Left-column money check: buy-ins vs cash-outs, chips left, who's in. */
export default function TableAudit({
  players,
  sessionSeconds,
}: {
  players: PlayerState[];
  sessionSeconds: number;
}) {
  const totalBuyIns = players.reduce((sum, p) => sum + p.buyIn, 0);
  const totalCashOuts = players.reduce((sum, p) => sum + (p.cashOut || 0), 0);
  const stillIn = players.filter((p) => p.cashOut === null);
  // Stacks aren't tracked during a cash game, so the only honest "leader"
  // is whoever has put the most money in (it used to wear a crown, which
  // usually crowned the night's biggest loser).
  const mostIn =
    stillIn.length > 0
      ? stillIn.reduce((best, p) => (p.buyIn > best.buyIn ? p : best), stillIn[0])
      : null;
  const showMostIn = !!mostIn && stillIn.some((p) => p.buyIn < mostIn.buyIn);

  const line = (words: string, figure: string, tone = "text-white") => (
    <div className="flex min-h-10 items-center justify-between gap-3 border-b border-white/[0.08] last:border-0">
      <dt className="text-[15px] font-medium text-[#C9C4B8]">{words}</dt>
      <dd className={`text-[17px] font-bold tabular-nums ${tone}`}>{figure}</dd>
    </div>
  );

  return (
    <section aria-label="The money" className="shrink-0 rounded-2xl bg-[#15171A] px-4 pb-1.5 pt-3">
      <h3 className="text-[17px] font-bold">The money</h3>
      <dl className="mt-1">
        {line("Buy-ins", formatMoney(totalBuyIns), "text-[#7DFF62]")}
        {line("Cashed out", formatMoney(totalCashOuts))}
        {line("On the table", formatMoney(totalBuyIns - totalCashOuts), "text-[#E8C98F]")}
        {line("Still in", `${stillIn.length} of ${players.length}`)}
        {stillIn.length > 0 && line("Average stack", formatMoney((totalBuyIns - totalCashOuts) / stillIn.length))}
        {showMostIn && mostIn && line("Most in", `${mostIn.name}, ${formatMoney(mostIn.buyIn)}`)}
        {line("Night so far", formatSessionTime(sessionSeconds))}
      </dl>
    </section>
  );
}
