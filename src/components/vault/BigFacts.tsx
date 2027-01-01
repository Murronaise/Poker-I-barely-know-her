/** Figures two to a row: what it is, the number, and a little more about it. */
export default function BigFacts({ facts }: { facts: readonly (readonly [name: string, value: string, more: string])[] }) {
  return (
    <dl className="grid grid-cols-2 gap-x-5">
      {facts.map(([name, value, more]) => (
        <div key={name} className="border-b border-white/[0.08] py-2.5">
          <dt className="text-[15px] font-medium text-[#C9C4B8]">{name}</dt>
          <dd className="text-[22px] font-bold leading-tight text-white">
            {value}
            <span className="block text-[14.5px] font-medium leading-snug text-[#C9C4B8]">{more}</span>
          </dd>
        </div>
      ))}
    </dl>
  );
}
