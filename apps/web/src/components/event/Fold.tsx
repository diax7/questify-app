"use client";

import { useState, type ReactNode } from "react";
import styles from "#src/components/event/event.module.css";

/** A part that few people need, folded away under its name; the name is the press that opens it. */
export function Fold({
  title,
  group = false,
  open = false,
  children,
}: Readonly<{
  title: ReactNode;
  /** It stands in a row of titled groups, and its name is as large as theirs. */
  group?: boolean;
  /** Whether it stands open when the page comes; after that it is the person's to open and close. */
  open?: boolean;
  children: ReactNode;
}>) {
  const [first] = useState(open);
  return (
    <details className={group ? `${styles.fold} ${styles.foldGroup}` : styles.fold} open={first}>
      <summary>{title}</summary>
      <div className={styles.foldBody}>{children}</div>
    </details>
  );
}
