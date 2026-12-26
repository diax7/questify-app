import { useCallback, useEffect, useRef, useState } from "react";
import type { ArtName } from "#src/art/registry.ts";
import { useCalm } from "#src/components/sheet-count.ts";

export const NOTICE_MS = 5000;

const FULL = { of: undefined, left: NOTICE_MS };

/** One line of news and the picture of what it is about. Two that read the same are still two, each with its own seconds. */
export type Notice = Readonly<{ text: string; art: ArtName }>;

/**
 * News that comes by itself, one line at a time. It waits for a calm screen: a sheet, a camera or a game would cover it,
 * and it would cover a lantern that catches light. So its seconds start only when that has gone, and go on where they
 * stopped when something covers it again: news is told once, not anew on every page. It stands back too while `greater`
 * news is about to open. It is one person's: what still waits when they sign out, or comes after it, is never
 * shown to the next.
 */
export function useNotices(signedIn: boolean, greater = false) {
  const [waiting, setWaiting] = useState<readonly Notice[]>([]);
  const calm = useCalm();
  const theirs = useRef(signedIn);
  useEffect(() => {
    theirs.current = signedIn;
    if (!signedIn) setWaiting([]);
  }, [signedIn]);
  const shown = calm && !greater ? waiting[0] : undefined;
  const add = useCallback((news: readonly Notice[]) => {
    if (theirs.current) setWaiting((now) => [...now, ...news]);
  }, []);
  const dismiss = useCallback(() => setWaiting((now) => now.slice(1)), []);
  const seconds = useRef<Readonly<{ of: Notice | undefined; left: number }>>(FULL);
  useEffect(() => {
    if (shown === undefined) return;
    const left = seconds.current.of === shown ? seconds.current.left : NOTICE_MS;
    const since = Date.now();
    const timer = setTimeout(dismiss, left);
    return () => {
      clearTimeout(timer);
      seconds.current = { of: shown, left: left - (Date.now() - since) };
    };
  }, [shown, dismiss]);
  return { shown, add, dismiss };
}
