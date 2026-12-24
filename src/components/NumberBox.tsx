"use client";

import { useState, type InputHTMLAttributes } from "react";

type Props = Omit<InputHTMLAttributes<HTMLInputElement>, "value" | "onChange" | "type"> & {
  value: number;
  /** Zero while it's empty. */
  onChange: (value: number) => void;
  /** Pounds are tidied to pennies ("0.10", "25"). Without it, whole numbers only. */
  money?: boolean;
};

/**
 * A box for a number. While it's being typed in it holds exactly what's been typed, so it can be cleared, and
 * "0." can become "0.50". The number is written out properly once you've moved on.
 */
export default function NumberBox({ value, onChange, money = false, ...rest }: Props) {
  const [typing, setTyping] = useState<string | null>(null);
  const tidy = money && !Number.isInteger(value) ? value.toFixed(2) : String(value);
  return (
    <input
      min="0"
      step={money ? "0.01" : "1"}
      inputMode={money ? "decimal" : "numeric"}
      {...rest}
      type="number"
      value={typing ?? tidy}
      onChange={(e) => {
        setTyping(e.target.value);
        const typed = money ? parseFloat(e.target.value) : parseInt(e.target.value, 10);
        onChange(Math.max(0, typed || 0));
      }}
      onBlur={() => setTyping(null)}
    />
  );
}
