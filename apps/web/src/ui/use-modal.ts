"use client";

import { useEffect, useRef, type KeyboardEvent, type RefObject, type SyntheticEvent } from "react";
import { keepFocus } from "#src/lib/use-kept-focus.ts";

/** The control that opened a surface, or the page's title when a link opened it: a drawer has an address of its own. */
function returnTo(opener: Element | null): HTMLElement | null {
  return opener instanceof HTMLElement && opener !== document.body && opener.isConnected
    ? opener
    : document.querySelector<HTMLElement>("main h1");
}

/**
 * The rules every surface over the page shares (`Dialog`, `Drawer`, `PhoneSheet`). It is a native modal `<dialog>`, so
 * the browser makes the rest of the page (top bar, navigation, skip link) unreachable by keyboard, pointer and screen
 * reader while it is open. Its heading takes the focus when it opens, or the control `first` names; Escape, and a phone's
 * Back gesture, ask the page to cancel unless it is `busy`; and the focus goes back to the control that opened it, with the
 * page where it was. When what somebody stands on inside it is taken away, its heading has the focus again.
 */
export function useModal({
  cancel,
  busy,
  first,
}: Readonly<{
  cancel: () => void;
  busy: boolean;
  first?: RefObject<HTMLElement | null> | undefined;
}>) {
  const dialog = useRef<HTMLDialogElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    const element = dialog.current;
    const opener = document.activeElement;
    if (element !== null && !element.open) {
      element.showModal();
    }
    const kept = element === null ? undefined : keepFocus(element, () => heading.current);
    (first?.current ?? heading.current)?.focus();
    return () => {
      kept?.();
      element?.close();
      const back = returnTo(opener);
      back?.focus({ preventScroll: back === opener });
    };
  }, [first]);
  // Escape (and a phone's Back button) asks the browser to close the dialog; the page decides instead, so a busy
  // dialog stays open and a cancelled one is unmounted by its owner.
  const askToCancel = () => {
    if (!busy) {
      cancel();
    }
  };
  return {
    dialog,
    heading,
    askToCancel,
    keys: {
      onKeyDown: (pressed: KeyboardEvent) => {
        // A menu or a list inside the dialog that took the Escape for itself has already used it.
        if (pressed.key === "Escape" && !pressed.defaultPrevented) {
          pressed.preventDefault();
          askToCancel();
        }
      },
      onCancel: (asked: SyntheticEvent) => {
        asked.preventDefault();
        askToCancel();
      },
    },
  };
}
