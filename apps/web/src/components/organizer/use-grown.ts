"use client";

import { useEffect, useRef, useState } from "react";

/**
 * Where the focus goes after "Show more": to the first row the press has brought, so the button may go with the last page
 * without taking the focus along. `box` holds the list, `count` is how many rows stand in it now.
 */
export function useGrown(count: number) {
  const box = useRef<HTMLDivElement>(null);
  const [from, setFrom] = useState<number | null>(null);
  useEffect(() => {
    if (from === null) {
      return;
    }
    // Once, and only for the rows of that press: somebody who comes later by themselves never takes the focus.
    setFrom(null);
    if (count > from) {
      const row = box.current?.querySelectorAll("li")[from];
      row?.querySelector<HTMLElement>("a, button")?.focus();
    }
  }, [from, count]);
  return {
    box,
    /** The rows that were asked for are there; `before` is how many stood in the list at the press. */
    came: (before: number) => setFrom(before),
  };
}
