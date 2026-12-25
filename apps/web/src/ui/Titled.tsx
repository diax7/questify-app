import type { ReactNode } from "react";
import { given } from "#src/ui/given.ts";
import { nameInfo } from "#src/ui/name-info.ts";
import styles from "#src/ui/surface.module.css";

/**
 * The info button (ADR-370) behind the last word of a title. The joiner before it ties the two: when that word goes to the
 * next line, the button goes with it, and never breaks the word to find its place.
 */
export function InfoTail({ info, title }: Readonly<{ info: ReactNode; title: ReactNode }>) {
  return (
    <span className={styles.tail}>
      {"\u2060"}
      {nameInfo(info, title)}
    </span>
  );
}

/** A title and its info button as one line of words. The title comes as `children`, and stands as it is without a button. */
export function Titled({
  info,
  title,
  children,
}: Readonly<{ info: ReactNode; title: ReactNode; children: ReactNode }>) {
  return given(info) ? (
    <div className={styles.titled}>
      {children}
      <InfoTail info={info} title={title} />
    </div>
  ) : (
    children
  );
}
