"use client";

import { useId, type ReactNode } from "react";
import styles from "#src/components/event/event.module.css";
import { FieldGroup } from "#src/ui/Field.tsx";

export type Option<Value extends string> = Readonly<{ value: Value; label: string }>;

/** What is wrong with a choice, under it. */
function Wrong({ id, error }: Readonly<{ id: string; error: string | undefined }>) {
  return error === undefined ? null : (
    <p id={id} role="alert" className={styles.error}>
      {error}
    </p>
  );
}

/** Ties a control to what is said about its choice, and marks it as the one to correct. */
const wrongAt = (id: string, wrong: boolean) =>
  wrong ? { "aria-invalid": true, "aria-describedby": id } : {};

/**
 * One of a few, as buttons side by side: the whole box is the press area of its choice. What is wrong with the choice
 * stands under it.
 */
export function Segments<Value extends string>({
  legend,
  info,
  options,
  value,
  error,
  disabled,
  change,
}: Readonly<{
  legend: ReactNode;
  info?: ReactNode;
  options: readonly Option<Value>[];
  value: Value;
  error?: string | undefined;
  disabled: boolean;
  change: (value: Value) => void;
}>) {
  const name = useId();
  const says = useId();
  return (
    <FieldGroup legend={legend} info={info}>
      <div className={styles.segments}>
        {options.map((option) => (
          <label key={option.value} className={styles.segment}>
            <input
              type="radio"
              name={name}
              value={option.value}
              checked={option.value === value}
              disabled={disabled}
              {...wrongAt(says, error !== undefined && option.value === value)}
              onChange={() => change(option.value)}
            />
            {option.label}
          </label>
        ))}
      </div>
      <Wrong id={says} error={error} />
    </FieldGroup>
  );
}

/**
 * Any of several, each a pill that is on or off. Once `most` of them are on, the others wait. What is wrong with the
 * choice stands under it, and its first pill takes the focus.
 */
export function Chips<Value extends string>({
  legend,
  info,
  options,
  chosen,
  most,
  error,
  disabled,
  change,
}: Readonly<{
  legend: ReactNode;
  info?: ReactNode;
  options: readonly Option<Value>[];
  chosen: readonly Value[];
  most?: number;
  error?: string | undefined;
  disabled: boolean;
  change: (value: Value, on: boolean) => void;
}>) {
  const id = useId();
  const full = most !== undefined && chosen.length >= most;
  return (
    <FieldGroup legend={legend} info={info}>
      <div className={styles.chips}>
        {options.map(({ value, label }, at) => {
          const on = chosen.includes(value);
          return (
            <label key={value} className={styles.chip}>
              <input
                type="checkbox"
                checked={on}
                disabled={disabled || (full && !on)}
                {...wrongAt(id, error !== undefined && at === 0)}
                onChange={(pressed) => change(value, pressed.currentTarget.checked)}
              />
              {label}
            </label>
          );
        })}
      </div>
      <Wrong id={id} error={error} />
    </FieldGroup>
  );
}
