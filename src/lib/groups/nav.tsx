"use client";

// Next's own link and router, kept to the group you're in. Use these instead of
// next/link and next/navigation's useRouter and usePathname: in Toby's group
// they're exactly the same, and in another one "/stats" means that group's.

import NextLink from "next/link";
import { usePathname as useNextPathname, useRouter as useNextRouter } from "next/navigation";
import { useMemo, type ComponentProps } from "react";
import { inGroup, withoutGroup } from "./address";
import { useGroupOf } from "./last";

export default function Link({ href, ...rest }: ComponentProps<typeof NextLink>) {
  const code = useGroupOf(useNextPathname() ?? "/");
  const to = typeof href === "string" ? inGroup(code, href) : href.pathname ? { ...href, pathname: inGroup(code, href.pathname) } : href;
  return <NextLink href={to} {...rest} />;
}

/** For something that isn't a page, like the calendar: a plain <a> to it, in the group you're in. */
export function useAddress(href: string): string {
  return inGroup(useGroupOf(useNextPathname() ?? "/"), href);
}

export function useRouter() {
  const router = useNextRouter();
  const code = useGroupOf(useNextPathname() ?? "/");
  return useMemo(
    () =>
      code === null
        ? router
        : {
            ...router,
            push: (href: string, options?: Parameters<typeof router.push>[1]) => router.push(inGroup(code, href), options),
            replace: (href: string, options?: Parameters<typeof router.replace>[1]) => router.replace(inGroup(code, href), options),
            prefetch: (href: string, options?: Parameters<typeof router.prefetch>[1]) => router.prefetch(inGroup(code, href), options),
          },
    [router, code],
  );
}

/** Which page this is, whoever's group it's in. */
export function usePathname(): string {
  return withoutGroup(useNextPathname() ?? "/");
}

/** The address as it is, group and all. Only for choosing between groups. */
export const useWholePath = (): string => useNextPathname() ?? "/";
