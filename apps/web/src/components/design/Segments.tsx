"use client";

import { useId, type ReactNode } from "react";
import styles from "#src/components/design/design.module.css";
import { LookPicture, type LookName } from "#src/components/design/LookPicture.tsx";

/** A few looks to choose from, side by side: a group of radio buttons to the keyboard and a screen reader. */
export function Segments<Value extends LookName>({
  label,
  choices,
  value,
  pick,
}: Readonly<{
  label: string;
  choices: readonly Readonly<{ value: Value; label: string }>[];
  value: Value;
  pick: (value: Value) => void;
}>) {
  const name = useId();
  return (
    <div role="radiogroup" aria-label={label} className={styles.strip}>
      {choices.map((choice) => (
        <label key={choice.value} className={`${styles.choice} ${styles.segment}`}>
          <input
            type="radio"
            name={name}
            checked={value === choice.value}
            onChange={() => pick(choice.value)}
          />
          <LookPicture look={choice.value} />
          <span>{choice.label}</span>
        </label>
      ))}
    </div>
  );
}

/** One setting in a line: its name, a chip when it does nothing now, and what sets it. */
export function Setting({
  name,
  note,
  children,
}: Readonly<{ name: string; note?: ReactNode; children: ReactNode }>) {
  return (
    <div className={styles.setting}>
      <span className={styles.settingName}>
        {name}
        {note}
      </span>
      {children}
    </div>
  );
}
