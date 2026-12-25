"use client";

import { useState, type ComponentProps } from "react";
import { numberTyped } from "#src/lib/reward-form.ts";
import { Input } from "#src/ui/Field.tsx";

const textOf = (value: number): string => (Number.isFinite(value) ? String(value) : "");

/** What was typed as a number: `NaN` for an empty box, and less than any limit allows for letters. */
function read(text: string): number {
  const value = numberTyped(text);
  return Number.isNaN(value) && text.trim() !== "" ? Number.NEGATIVE_INFINITY : value;
}

/**
 * A whole number of a form, typed with the digits of any keyboard. The form holds the number and this box the text, so
 * what is typed is never put right under somebody's fingers; an emptied box is `NaN`, which the form says is missing, or
 * takes for "none" where nothing is needed.
 */
export function NumberBox({
  value,
  change,
  ...input
}: Omit<ComponentProps<"input">, "value" | "onChange" | "type"> &
  Readonly<{ value: number; change: (value: number) => void }>) {
  const [box, setBox] = useState(() => ({ value, text: textOf(value) }));
  if (!Object.is(box.value, value)) {
    setBox({ value, text: Object.is(read(box.text), value) ? box.text : textOf(value) });
  }
  return (
    <Input
      inputMode="numeric"
      autoComplete="off"
      {...input}
      value={box.text}
      onChange={({ target }) => {
        const typed = read(target.value);
        setBox({ value: typed, text: target.value });
        change(typed);
      }}
    />
  );
}
