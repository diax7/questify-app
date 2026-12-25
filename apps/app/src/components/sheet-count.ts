import { useIsFocused } from "expo-router";
import { createContext, useContext, useEffect, useSyncExternalStore } from "react";

/** What is on the screen now: the sheets over the page, those of them that fall, and the moments that play on the page itself. */
const now = { sheets: 0, falling: 0, moments: 0 };
const listeners = new Set<() => void>();

/** Counts one more until the returned function runs. */
function counter(what: keyof typeof now): () => () => void {
  const change = (by: 1 | -1) => {
    now[what] += by;
    for (const listener of listeners) {
      listener();
    }
  };
  return () => {
    change(1);
    let over = false;
    return () => {
      if (!over) {
        over = true;
        change(-1);
      }
    };
  };
}

/** Counts one sheet as open until the returned function runs (Sheet calls it while visible). */
export const sheetOpened = counter("sheets");

/** Counts one of them as falling until the returned function runs: it is still there, but it goes. */
export const sheetFalls = counter("falling");

/** Counts a moment that plays on the page itself until the returned function runs. */
export const momentStarted = counter("moments");

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
};

const useCount = (read: () => number): number => useSyncExternalStore(subscribe, read, read);

/** How many sheets are open now, so the live poll card waits for a calm screen (T-306). */
export function useOpenSheets(): number {
  return useCount(() => now.sheets);
}

/** A sheet lies over the page to stay. Under one that falls the page is coming back: what it has to show begins now. */
export function useCovered(): boolean {
  return useCount(() => now.sheets - now.falling) > 0;
}

/** Whether the part of a page this lies in is in front. A page that keeps a half it does not show says so around it. */
export const InFront = createContext(true);

/** The page is the one that is looked at, and nothing lies over it to stay: what it has to show can be seen. */
export function useInView(): boolean {
  const inFront = useContext(InFront);
  const looked = useIsFocused();
  const covered = useCovered();
  return inFront && looked && !covered;
}

/** Nothing lies over the page and no moment plays on it: news may come by itself. */
export function useCalm(): boolean {
  return useCount(() => now.sheets + now.moments) === 0;
}

/** While a moment plays on the page itself, such as a lantern that catches light, what comes by itself waits. */
export function useMoment(plays: boolean): void {
  useEffect(() => (plays ? momentStarted() : undefined), [plays]);
}

/** True for all that lies in a sheet. */
export const SheetContext = createContext(false);

/**
 * For a page that must not be disturbed, such as a camera or a game: nothing opens by itself over it. A sheet counts for
 * all that lies in it: counted twice, a seal would still cover the trail while its sheet falls.
 */
export function useNothingOver(): void {
  const inSheet = useContext(SheetContext);
  const counts = useIsFocused() && !inSheet;
  useEffect(() => (counts ? sheetOpened() : undefined), [counts]);
}
