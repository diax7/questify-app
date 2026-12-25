"use client";

import { useEffect } from "react";
import { afterChanges } from "#src/lib/post-json.ts";
import { useConsoleRead } from "#src/lib/use-console-read.ts";

/**
 * One thing about the event (a case, a switch, a set of limits), read when the page opens and again by itself right after
 * anything in the event was changed here, so what the server made of a change is what stands on screen. `under` is the
 * event's address in the API.
 */
export function useEventRead<T>(
  path: string,
  read: (body: unknown) => T | undefined,
  under: string,
  everyMs?: number,
) {
  const { state, reload, refresh, outdate } = useConsoleRead(path, read, everyMs);
  useEffect(
    () => afterChanges(`${under}/`, () => void refresh(), outdate),
    [under, refresh, outdate],
  );
  return { state, reload, refresh };
}
