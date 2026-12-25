import type { ReactNode } from "react";
import { Field, Input } from "#src/ui/Field.tsx";

/**
 * A labelled whole number that hands back what was typed, so a form can check it as a whole. It is a box of text on
 * purpose: a number input takes no digits from an Arabic keyboard.
 */
export function NumberField({
  label,
  value,
  invalid,
  help,
  info,
  error,
  change,
  disabled = false,
}: Readonly<{
  label: string;
  value: number | string;
  invalid: boolean;
  /** A line under the field saying what it takes; the error replaces it while the value is wrong. */
  help?: string;
  /** An `InfoTip` beside the label, for a field that truly needs explaining (ADR-370). */
  info?: ReactNode;
  error?: string;
  change: (text: string) => void;
  disabled?: boolean;
}>) {
  return (
    <Field
      label={label}
      help={invalid ? undefined : help}
      info={info}
      error={invalid ? error : undefined}
    >
      <Input
        inputMode="numeric"
        autoComplete="off"
        dir="ltr"
        value={value}
        disabled={disabled}
        aria-invalid={invalid}
        onChange={({ target }) => change(target.value)}
      />
    </Field>
  );
}
