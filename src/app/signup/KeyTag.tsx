"use client";

// The new member's brass key tag, stamped with their name as they type.
// Decorative only: the name field below is the real input.

export default function KeyTag({ name }: { name: string }) {
  return (
    <div aria-hidden="true" className="flex items-center justify-center pb-1">
      <span className="-mr-3 size-9 shrink-0 rounded-full border-[3px] border-[#93692F]" />
      <span className="relative flex h-14 min-w-44 max-w-64 items-center gap-3 rounded-l-full rounded-r-md bg-[linear-gradient(170deg,#F3DDA9,#C89A55_45%,#93692F)] pl-4 pr-5 text-[#15171A] shadow-[0_4px_10px_#000]">
        <span className="size-3.5 shrink-0 rounded-full bg-[#070909] shadow-[inset_0_0_0_1px_#5a3c12]" />
        <span className="min-w-0">
          <span className="block text-[13px] font-semibold leading-tight">Member</span>
          <span className="block truncate text-[19px] font-bold leading-tight">{name || "Your name here"}</span>
        </span>
      </span>
    </div>
  );
}
