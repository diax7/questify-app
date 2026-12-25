"use client";

import { useEffect } from "react";

/** Whoever takes something away may hand the focus on by itself; this waits for that first. */
const SETTLE_MS = 100;

/**
 * Watches `place`, which can take away the very button somebody stands on when it redraws itself: a row that was dealt
 * with, a step that is done, a page that turned live. What `heading` finds then takes the keyboard's place, so the next Tab
 * goes on from here and not from the top of the browser. What it returns ends the watch.
 */
export function keepFocus(place: HTMLElement, heading: () => HTMLElement | null): () => void {
  let stood: Element | null = null;
  let soon: ReturnType<typeof setTimeout> | undefined;
  const stand = ({ target }: FocusEvent) => {
    stood = target instanceof Element ? target : null;
  };
  const check = () => {
    if (document.activeElement !== document.body) {
      return;
    }
    // What is still there was left by the person, who knows where they are.
    if (stood !== null && !stood.isConnected) {
      heading()?.focus({ preventScroll: true });
    }
    stood = null;
  };
  const later = () => {
    clearTimeout(soon);
    soon = setTimeout(check, SETTLE_MS);
  };
  const redrawn = new MutationObserver(later);
  redrawn.observe(place, { childList: true, subtree: true });
  place.addEventListener("focusin", stand);
  place.addEventListener("focusout", later);
  return () => {
    clearTimeout(soon);
    redrawn.disconnect();
    place.removeEventListener("focusin", stand);
    place.removeEventListener("focusout", later);
  };
}

/** Keeps the focus on a page that redraws itself: its title takes it. Drawers and dialogs do the same by themselves. */
export function useKeptFocus(): void {
  useEffect(() => {
    const page = document.querySelector("main");
    return page === null ? undefined : keepFocus(page, () => page.querySelector("h1"));
  }, []);
}
