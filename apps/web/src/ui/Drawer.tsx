"use client";

import type { Language } from "@questify/shared";
import { useEffect, useId, useRef, type PointerEvent, type ReactNode, type RefObject } from "react";
import { useConfirmation } from "#src/components/useConfirmation.tsx";
import { translatorFor } from "#src/lib/language.ts";
import { useLeaveGuard } from "#src/lib/use-leave-guard.ts";
import { UnsavedHost, useUnsavedReports } from "#src/lib/use-unsaved.ts";
import { given } from "#src/ui/given.ts";
import { IconButton } from "#src/ui/IconControl.tsx";
import type { MenuItems } from "#src/ui/Menu.tsx";
import { RowMenu } from "#src/ui/RowMenu.tsx";
import styles from "#src/ui/overlay.module.css";
import { ToastOutlet } from "#src/ui/Toast.tsx";
import { useModal } from "#src/ui/use-modal.ts";

type PanelProps = Readonly<{
  language: Language;
  title: ReactNode;
  /** Who it is from, before the title: their picture. */
  picture?: ReactNode;
  /** A chip beside the title: Draft, Paused. */
  state?: ReactNode;
  menu?: MenuItems;
  close: () => void;
  /** While something is being saved: Escape and the close button wait. */
  busy?: boolean;
  /** The control that takes the focus instead of the title: the field a drawer is opened to fill in. */
  first?: RefObject<HTMLElement | null> | undefined;
  /** The panel's own buttons, always in sight at its bottom edge. A form that is saved has a `SaveBar` instead. */
  foot?: ReactNode;
  /** The id of what it is about. When it turns to the next item without closing, the focus starts over with it. */
  about?: string | undefined;
  children: ReactNode;
}>;

/** Whether a press landed beside the panel, on the dimmed page. */
function besidePanel(pressed: PointerEvent<HTMLDialogElement>): boolean {
  if (pressed.target !== pressed.currentTarget) {
    return false;
  }
  const box = pressed.currentTarget.getBoundingClientRect();
  return (
    pressed.clientX < box.left ||
    pressed.clientX > box.right ||
    pressed.clientY < box.top ||
    pressed.clientY > box.bottom
  );
}

/** Closing asks first while a form inside holds unsaved edits, whichever way it is closed, the Back button included. */
function useAskedClose(language: Language, close: () => void) {
  const t = translatorFor(language);
  const { unsaved, report } = useUnsavedReports();
  const { ask, dialog } = useConfirmation(language);
  const discard = (leave: () => void) =>
    ask({
      title: t("setup.unsaved.title"),
      body: t("common.unsavedBody"),
      confirmLabel: t("setup.unsaved.confirm"),
      tone: "danger",
      run: leave,
    });
  const release = useLeaveGuard(unsaved, discard, "drawer");
  const leave = () => {
    if (!unsaved) {
      close();
      return;
    }
    discard(() => {
      release();
      close();
    });
  };
  return { leave, report, question: dialog };
}

/** The next item in the same panel is read out and seen from its top, as if it had just been opened. */
function useTurn(
  about: string | undefined,
  dialog: RefObject<HTMLElement | null>,
  start: RefObject<HTMLElement | null>,
): void {
  const shown = useRef(about);
  useEffect(() => {
    if (shown.current !== about) {
      shown.current = about;
      dialog.current?.scrollTo({ top: 0 });
      start.current?.focus();
    }
  }, [about, dialog, start]);
}

function Panel({
  language,
  title,
  picture,
  state,
  menu,
  close,
  busy = false,
  first,
  foot,
  about,
  look,
  children,
}: PanelProps & Readonly<{ look: string }>) {
  const t = translatorFor(language);
  const id = useId();
  const { leave, report, question } = useAskedClose(language, close);
  const { dialog, heading, askToCancel, keys } = useModal({ cancel: leave, busy, first });
  useTurn(about, dialog, first ?? heading);
  const pressedBeside = useRef(false);
  return (
    <dialog
      ref={dialog}
      aria-labelledby={id}
      className={`${styles.panel} ${look}`}
      onPointerDown={(pressed) => {
        pressedBeside.current = besidePanel(pressed);
      }}
      onPointerUp={(pressed) => {
        if (pressedBeside.current && besidePanel(pressed)) {
          askToCancel();
        }
      }}
      {...keys}
    >
      <header className={styles.panelHead}>
        {picture}
        <div className={styles.panelTitle}>
          <h2 id={id} ref={heading} tabIndex={-1}>
            {title}
          </h2>
          {state}
        </div>
        {menu === undefined ? null : <RowMenu language={language} items={menu} />}
        <IconButton icon="close" label={t("common.close")} disabled={busy} onClick={askToCancel} />
      </header>
      <UnsavedHost.Provider value={report}>
        <div className={styles.panelBody}>{children}</div>
        {given(foot) ? <div className={styles.panelFoot}>{foot}</div> : null}
      </UnsavedHost.Provider>
      {question}
      <ToastOutlet />
    </dialog>
  );
}

/**
 * One item of a list, or a new one, at the end side of the page: the list stays where it was behind it. It fills the
 * window under 720 px. Its place in the address comes from `useDrawerAddress`, so a link opens it and Back closes it.
 * Closing asks first while a `SaveBar` inside says something is unsaved. `beside` is what stands next to the form when
 * there is room (the live phone), and makes the drawer wide.
 */
export function Drawer({
  beside,
  children,
  ...panel
}: PanelProps & Readonly<{ beside?: ReactNode }>) {
  if (beside === undefined || beside === null) {
    return (
      <Panel {...panel} look={styles.drawer}>
        {children}
      </Panel>
    );
  }
  return (
    <Panel {...panel} look={`${styles.drawer} ${styles.drawerWide}`}>
      <div className={styles.pair}>
        <div className={styles.pairMain}>{children}</div>
        <div className={styles.pairSide}>{beside}</div>
      </div>
    </Panel>
  );
}

/**
 * What stands beside the page on a wide window, opened over it on a narrow one: the phone preview, a set of filters. A
 * sheet from the bottom edge that leaves a strip of the page in sight.
 */
export function PhoneSheet(props: PanelProps) {
  return <Panel {...props} look={styles.sheet} />;
}
