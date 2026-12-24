"use client";

import { usePathname } from "next/navigation";
import { useEffect, useRef } from "react";
import { codeIn } from "./address";
import { groupIs } from "./here";

/** Tells the phone which group its page is for. Above the page, so it's known before anything's asked for. */
export function GroupIs({ code, id }: { code: string; id: string }) {
  if (typeof window !== "undefined") groupIs(code, id);
  return null;
}

/**
 * Going from one group to another starts afresh: names, nights and who's a host
 * are remembered between pages, and must never carry over.
 */
export function GroupChange() {
  const code = codeIn(usePathname() ?? "/");
  const was = useRef(code);
  useEffect(() => {
    if (was.current !== code) window.location.reload();
  }, [code]);
  return null;
}
