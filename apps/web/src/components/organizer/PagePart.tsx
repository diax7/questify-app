"use client";

import { useId, type ReactNode } from "react";
import styles from "#src/components/organizer/page-part.module.css";
import { given } from "#src/ui/given.ts";
import { SubHeading } from "#src/ui/Section.tsx";

/** A named part of a page that is no box itself: its heading, and the list or the cards under it. */
export function PagePart({
  title,
  count,
  aside,
  children,
}: Readonly<{
  title: string;
  /** How many there are, beside the name; left out while nobody knows. */
  count?: string | undefined;
  /** What stands at the end of the heading's line: a short fact, one button. */
  aside?: ReactNode;
  children: ReactNode;
}>) {
  const id = useId();
  return (
    <section className={styles.part} aria-labelledby={id}>
      <div className={styles.head}>
        <SubHeading as="h2" id={id}>
          {title}
          {count === undefined ? null : <span className={styles.count}> {count}</span>}
        </SubHeading>
        {given(aside) ? <div className={styles.aside}>{aside}</div> : null}
      </div>
      {children}
    </section>
  );
}
