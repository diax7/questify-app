"use client";

import { useId, type ReactNode, type RefObject } from "react";
import styles from "#src/ui/surface.module.css";
import { ToastOutlet } from "#src/ui/Toast.tsx";
import { useModal } from "#src/ui/use-modal.ts";

/**
 * A question over the page: a heading that takes focus when it opens, its content, then its buttons (Cancel first, the
 * action last). Escape cancels unless `busy`, and focus goes back to the control that opened it (`useModal`). For a form
 * beside a list use a `Drawer`.
 */
export function Dialog({
  title,
  titleId,
  describedById,
  role = "alertdialog",
  cancel,
  busy = false,
  first,
  actions,
  children,
}: Readonly<{
  title: ReactNode;
  titleId?: string;
  /** The id of the sentence that says what happens, read with the title. */
  describedById?: string;
  role?: "dialog" | "alertdialog";
  cancel: () => void;
  busy?: boolean;
  /** The control that takes the focus when it opens; the heading does without it. */
  first?: RefObject<HTMLElement | null> | undefined;
  actions: ReactNode;
  children?: ReactNode;
}>) {
  const ownId = useId();
  const id = titleId ?? ownId;
  const { dialog, heading, keys } = useModal({ cancel, busy, first });
  return (
    <dialog
      ref={dialog}
      role={role}
      aria-labelledby={id}
      aria-describedby={describedById}
      className={styles.dialog}
      {...keys}
    >
      <h2 id={id} ref={heading} tabIndex={-1} className={styles.sectionTitle}>
        {title}
      </h2>
      {children}
      <div className={`${styles.toolbar} ${styles.toolbarEnd}`}>{actions}</div>
      <ToastOutlet />
    </dialog>
  );
}
