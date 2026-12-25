"use client";

import { useEffect, useRef } from "react";

/**
 * A button is off while its request runs, and the browser takes the focus from it then. Once it can be pressed again it
 * has the focus back, unless that has moved on: to the next request of a list, a dialog, or where the person put it.
 * What it returns is called when the button is pressed; when a dialog asked first, with the button that opened it.
 */
export function useFocusBack(busy: boolean): (button?: Element | null) => void {
  const pressed = useRef<Element | null>(null);
  useEffect(() => {
    if (busy) {
      return;
    }
    const button = pressed.current;
    pressed.current = null;
    if (button instanceof HTMLElement && document.activeElement === document.body) {
      button.focus({ preventScroll: true });
    }
  }, [busy]);
  return (button = document.activeElement) => {
    pressed.current = button;
  };
}
