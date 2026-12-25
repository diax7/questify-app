"use client";

import { useMemo, useState, useSyncExternalStore } from "react";
import { isGroupOpen, readChoices } from "#src/lib/menu-groups.ts";

/** Fired on the window when this page keeps a choice; the browser's own `storage` event only reaches the other tabs. */
const KEPT = "questify:menu-groups";

/** What this page has kept, for a browser that keeps nothing itself. */
const own = new Map<string, string>();

function read(store: string): string | null {
  try {
    return window.localStorage.getItem(store) ?? own.get(store) ?? null;
  } catch {
    return own.get(store) ?? null;
  }
}

function keep(store: string, choices: string): void {
  own.set(store, choices);
  try {
    window.localStorage.setItem(store, choices);
  } catch {
    // Storage is off or full: the choice holds until the page is closed.
  }
  window.dispatchEvent(new Event(KEPT));
}

const subscribe = (changed: () => void): (() => void) => {
  window.addEventListener("storage", changed);
  window.addEventListener(KEPT, changed);
  return () => {
    window.removeEventListener("storage", changed);
    window.removeEventListener(KEPT, changed);
  };
};

/**
 * Which groups of a menu stand open. A group the person opens or closes stays that way in this browser, per `store`
 * (an event, the console); before that `first` decides. `page` is the open page's address and `current` its group.
 */
export function useMenuGroups({
  store,
  first,
  current,
  page,
}: Readonly<{ store: string; first: readonly string[]; current: string | null; page: string }>) {
  const kept = useSyncExternalStore(
    subscribe,
    () => read(store),
    () => null,
  );
  const choices = useMemo(() => readChoices(kept), [kept]);
  const [shutOn, setShutOn] = useState<string | null>(null);
  const now = { choices, first, current, shutHere: shutOn === page };
  return {
    isOpen: (key: string) => isGroupOpen(key, now),
    toggle: (key: string) => {
      const open = !isGroupOpen(key, now);
      if (key === current) {
        setShutOn(open ? null : page);
      }
      keep(store, JSON.stringify({ ...choices, [key]: open }));
    },
  };
}
