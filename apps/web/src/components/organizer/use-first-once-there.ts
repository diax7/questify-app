"use client";

import { useEffect, useRef, type RefObject } from "react";

/** Still where the drawer put them: on its title, or nowhere, as after a "Try again" that is gone by now. */
export const isOnTitle = (at: Element | null): boolean =>
  at === null || at === document.body || at.matches("dialog h2");

/**
 * A drawer opens on its title while its form is still being read. Once the form is there the focus goes on to the field
 * it is opened to fill in, unless the person has gone somewhere else meanwhile.
 */
export function useFirstOnceThere(
  first: RefObject<HTMLElement | null> | undefined,
  there: boolean,
): void {
  const waited = useRef(false);
  useEffect(() => {
    if (!there) {
      waited.current = true;
    } else if (waited.current) {
      waited.current = false;
      if (isOnTitle(document.activeElement)) {
        first?.current?.focus();
      }
    }
  }, [first, there]);
}
