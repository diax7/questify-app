"use client";

import { useEffect, useRef } from "react";

/**
 * When a press replaces what the page shows, the button that had the focus is gone. The focus goes to what came in its
 * place, the page's heading unless told otherwise, so the next key goes on from there and a screen reader says where the
 * person is. What comes after "reading" is how the page begins: nobody pressed anything, and the focus stays.
 */
export function useFocusNew(shows: string, target = "#main h1"): void {
  const before = useRef(shows);
  useEffect(() => {
    const was = before.current;
    before.current = shows;
    if (was === shows || was === "reading") return;
    document.querySelector<HTMLElement>(target)?.focus({ preventScroll: true });
  }, [shows, target]);
}
