import type { ReactNode } from "react";
import styles from "#src/components/event/event.module.css";

/**
 * Two columns that go their own way: every card is as high as what is in it, and none is stretched to its neighbour.
 * Where there is no room for both, the second stands under the first.
 */
export function Halves({ first, second }: Readonly<{ first: ReactNode; second: ReactNode }>) {
  return (
    <div className={styles.halves}>
      <div className={styles.half}>{first}</div>
      <div className={styles.half}>{second}</div>
    </div>
  );
}
