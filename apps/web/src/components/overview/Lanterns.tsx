import type { CSSProperties } from "react";
import styles from "#src/components/overview/overview.module.css";

/** The lantern of the drawn pictures in a few strokes, so that it still reads when it is as small as a letter. */
function Lantern({ lit, at }: Readonly<{ lit: boolean; at: number }>) {
  return (
    <svg
      className={lit ? `${styles.lantern} ${styles.lit}` : styles.lantern}
      style={{ "--at": at } as CSSProperties}
      viewBox="0 0 24 42"
    >
      <circle className={styles.frame} cx="12" cy="4.6" r="3.2" fill="none" strokeWidth="1.8" />
      <path className={styles.glass} d="M5.4 17h13.2v15H5.4z" />
      {lit ? (
        <path
          className={styles.flame}
          d="M12 19.2c2.6 3.1 3.7 5 3.7 7.1a3.7 3.7 0 0 1-7.4 0c0-2.1 1.1-4 3.7-7.1z"
        />
      ) : null}
      <path className={styles.frame} d="M5.4 17v15M18.6 17v15" fill="none" strokeWidth="1.8" />
      <path className={styles.dome} d="M5.2 14.6C5.2 10.4 8.3 8 12 8s6.8 2.4 6.8 6.6z" />
      <path
        className={styles.dome}
        d="M4.6 34h14.8l1.7 4.6a1 1 0 0 1-.9 1.4H3.8a1 1 0 0 1-.9-1.4z"
      />
      <path className={styles.rim} d="M4 14.4h16v2.8H4zM4 31.6h16v2.8H4z" />
    </svg>
  );
}

/**
 * One lantern for each line of the checklist, lit when the line is ready: the evening's way, as players walk it in the
 * app. Drawn here and not loaded, so it stands beside its number from the first moment. The number says the same in words.
 */
export function Lanterns({ done, total }: Readonly<{ done: number; total: number }>) {
  return (
    <span className={styles.lanterns} aria-hidden="true">
      {Array.from({ length: total }, (_, at) => (
        <Lantern key={at} at={at} lit={at < done} />
      ))}
    </span>
  );
}
