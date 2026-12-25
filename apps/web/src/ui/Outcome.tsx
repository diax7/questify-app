import type { ReactNode } from "react";
import { given } from "#src/ui/given.ts";
import styles from "#src/ui/overlay.module.css";

/** What describes a button once its outcome is said, for `aria-describedby`; nothing without one. */
export const toldBy = (id: string, outcome: ReactNode): Readonly<{ "aria-describedby"?: string }> =>
  given(outcome) ? { "aria-describedby": id } : {};

/** What the button is about to do, on a line of its own over it: in the foot of a drawer or in a save bar. */
export const Outcome = ({ id, children }: Readonly<{ id: string; children?: ReactNode }>) =>
  given(children) ? (
    <div id={id} className={styles.outcome}>
      {children}
    </div>
  ) : null;
