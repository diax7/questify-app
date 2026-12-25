"use client";

import { useEffect, useRef } from "react";

/**
 * A step takes the place of the one before it on the same address, and what was pressed goes with it. Where the new step
 * has no field to start in, the page's title takes the focus, as it does on any new page.
 */
export function useStepFocus(step: string): void {
  const last = useRef(step);
  useEffect(() => {
    if (last.current !== step) {
      last.current = step;
      if (document.activeElement === document.body) {
        document.querySelector<HTMLElement>("main h1")?.focus({ preventScroll: true });
      }
    }
  }, [step]);
}
