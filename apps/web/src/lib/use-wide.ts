"use client";

import { useCallback, useSyncExternalStore } from "react";

/** From here on the navigation stands beside the page (`ui/shell.module.css`); under it, it is a sheet. */
const WIDE = "(min-width: 64rem)";
/** From here on the live phone has room beside a form; under it, it opens over the page. */
const ROOM_FOR_PHONE = "(min-width: 80rem)";
/** Up to here a list's row is two lines: its name, and its facts under it. */
const NARROW = "(max-width: 45rem)";

/** Whether the window is this wide; `onServer` is what the page is drawn with before anyone knows. */
function useMedia(query: string, onServer: boolean): boolean {
  const subscribe = useCallback(
    (changed: () => void) => {
      const width = window.matchMedia(query);
      width.addEventListener("change", changed);
      return () => width.removeEventListener("change", changed);
    },
    [query],
  );
  return useSyncExternalStore(
    subscribe,
    () => window.matchMedia(query).matches,
    () => onServer,
  );
}

/** Whether the navigation has its column. True on the server, whose page is drawn before anyone knows. */
export const useWide = (): boolean => useMedia(WIDE, true);

/** Whether the live phone stands beside the form: what does not show must not load either. */
export const useRoomForPhone = (): boolean => useMedia(ROOM_FOR_PHONE, false);

/** Whether the page is as narrow as a phone's: for what stands in another place there. */
export const useNarrow = (): boolean => useMedia(NARROW, false);
