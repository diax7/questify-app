"use client";

import { useEffect, useRef, useState, type RefObject } from "react";

/** Puts the focus on a row: on what it opens or does, or on the row itself when there is nothing to press in it. */
function focusRow(row: Element | undefined): void {
  if (!(row instanceof HTMLElement)) {
    return;
  }
  const target = row.querySelector<HTMLElement>("a, button") ?? row;
  if (target === row) {
    row.tabIndex = -1;
  }
  target.focus();
}

/**
 * A list that grows by a press on "More": the first new row takes the focus, so the button may go without taking it
 * along. `box` holds the list, the table or the lists of several days, `count` is how many rows it shows; `asked` is
 * said with the press, `gaveUp` when nothing came.
 */
export function useNewRows(count: number): Readonly<{
  box: RefObject<HTMLDivElement | null>;
  asked: () => void;
  gaveUp: () => void;
}> {
  const box = useRef<HTMLDivElement>(null);
  const [from, setFrom] = useState<number | null>(null);
  useEffect(() => {
    if (from !== null && count > from) {
      focusRow(box.current?.querySelectorAll(":is(ul, ol, tbody) > *")[from]);
      setFrom(null);
    }
  }, [from, count]);
  return { box, asked: () => setFrom(count), gaveUp: () => setFrom(null) };
}
