import type { ReactNode } from "react";
import styles from "#src/components/event/event.module.css";

/** Something of the event that can no longer be changed: its name and its value in words, not a grey field. */
export function Fixed({
  label,
  info,
  children,
}: Readonly<{ label: string; info?: ReactNode; children: ReactNode }>) {
  return (
    <div className={styles.fixed}>
      <span className={styles.fixedLabel}>
        {label}
        {info}
      </span>
      <strong>{children}</strong>
    </div>
  );
}
