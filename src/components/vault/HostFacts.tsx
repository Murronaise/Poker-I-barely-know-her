/** A few numbers about the page, two to a line: what it is, then how many. */
export default function HostFacts({ facts }: { facts: [label: string, value: string, waiting?: boolean][] }) {
  return (
    <dl className="grid grid-cols-2 gap-x-5 border-b border-white/[0.08] pb-4">
      {facts.map(([label, value, waiting]) => (
        <div key={label} className="min-w-0 pt-3">
          <dt className="text-[15px] font-medium text-[#C9C4B8]">{label}</dt>
          <dd className={`text-[26px] font-bold leading-tight tabular-nums [overflow-wrap:anywhere] ${waiting ? "text-[#FF9F2E]" : "text-white"}`}>{value}</dd>
        </div>
      ))}
    </dl>
  );
}
