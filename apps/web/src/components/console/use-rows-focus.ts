"use client";

import { useEffect, useRef } from "react";
import { actionId, afterLost } from "#src/components/inbox/use-answered.ts";

/**
 * A row that is dealt with leaves its list, and what had the focus in it goes along. The row after it takes the focus
 * then, or the one before it when it was the last, or when none is left the title of the drawer the list is in, else the
 * page's. `keys` are the rows shown, and a row's button carries `actionId(key)`.
 */
export function useRowsFocus(keys: readonly string[]): void {
  const before = useRef(keys);
  useEffect(() => {
    const had = before.current;
    before.current = keys;
    const gone = had.find((key) => !keys.includes(key));
    if (gone === undefined || document.activeElement !== document.body) {
      return;
    }
    const next = afterLost(keys, gone, had);
    const button = next === null ? null : document.getElementById(actionId(next));
    const drawer = [...document.querySelectorAll("dialog[open]")].at(-1);
    const title = drawer?.querySelector("h2") ?? document.querySelector<HTMLElement>("main h1");
    (button ?? title)?.focus();
  });
}
