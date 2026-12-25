"use client";

import type { ReactNode } from "react";
import { useReadOnly } from "#src/ui/ReadOnly.tsx";
import styles from "#src/ui/surface.module.css";

/**
 * A page's main action, on a phone at the bottom edge unless the head is small: `data-primary-action` marks it there, and
 * the shell ends the page above it. Where nothing can be changed only one that `reads` stays.
 */
export function MainAction({
  compact,
  reads,
  children,
}: Readonly<{ compact: boolean; reads: boolean; children: ReactNode }>) {
  return useReadOnly() && !reads ? null : (
    <div className={styles.primaryAction} data-primary-action={compact ? undefined : ""}>
      {children}
    </div>
  );
}
