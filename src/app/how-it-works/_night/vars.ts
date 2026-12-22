import type { CSSProperties } from "react";

/** Lets an inline style set the CSS variables the stylesheet reads. */
export const vars = (values: Record<`--${string}`, string | number>) => values as CSSProperties;
