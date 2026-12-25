"use client";

import { useState, type ReactNode } from "react";
import styles from "#src/components/organizer/form-card.module.css";
import { IconButton } from "#src/ui/IconControl.tsx";

/**
 * One of several that a form holds, a question of a quiz or a milestone of a goal: folded to its name and a few words of
 * what is in it, so all of them are seen at once.
 */
export function FormCard({
  title,
  brief,
  open,
  remove,
  children,
}: Readonly<{
  title: string;
  /** What is in it, beside its name while it is folded. */
  brief: string | undefined;
  /** Whether it stands open when it appears; after that it is the person's to open and close. */
  open: boolean;
  /** Takes it out of the form; left out where it has to stay. */
  remove?: Readonly<{ label: string; disabled: boolean; press: () => void }> | undefined;
  children: ReactNode;
}>) {
  const [first] = useState(open);
  return (
    <div role="group" aria-label={title} className={styles.card}>
      <details open={first}>
        <summary>
          <strong>{title}</strong>
          <span>{brief}</span>
        </summary>
        <div className={styles.body}>{children}</div>
      </details>
      {remove === undefined ? null : (
        <IconButton
          icon="trash"
          label={remove.label}
          disabled={remove.disabled}
          onClick={remove.press}
        />
      )}
    </div>
  );
}
