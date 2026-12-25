import { useFocusEffect } from "expo-router";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { oneAtATime } from "#src/api/one-at-a-time.ts";
import { reach } from "#src/api/reach.ts";
import { front } from "#src/platform/front.ts";

/** Told when what is on the screen may have gone stale: the app is in front again, or the connection is back. */
export function onReturn(read: () => void): () => void {
  const stops = [front.onChange((here) => (here ? read() : undefined)), reach.onReturn(read)];
  return () => {
    for (const stop of stops) stop();
  };
}

/**
 * Keeps a screen's data fresh for as long as a person looks at it: `read` (a `useCallback`; a new one is read at once)
 * runs when the screen gains focus, when the app comes back to the front and when the connection returns. The answer is
 * the same read for `Failed` and for a pull, never two at once; after a change of your own call `read` itself. A screen
 * without rules of its own uses `useRead`, which does all of this.
 */
export function useFresh(read: () => Promise<unknown>): () => Promise<void> {
  const again = useMemo(() => oneAtATime(read), [read]);
  useFocusEffect(
    useCallback(() => {
      void again();
      return onReturn(() => void again());
    }, [again]),
  );
  return again;
}

/** The same two returns for what belongs to a whole event or the whole app, which has no focus of its own. */
export function useReturn(read: () => unknown): void {
  const latest = useRef(read);
  latest.current = read;
  useEffect(() => onReturn(() => void latest.current()), []);
}

/** Pull to refresh, as `Screen` takes it. */
export type Pull = Readonly<{ pulling: boolean; pull: () => void }>;

/** A pull for a screen with a loader of its own: pass what `useFresh` gave. `useRead` brings its own. */
export function usePull(again: () => Promise<unknown>): Pull {
  const [pulling, setPulling] = useState(false);
  const pull = useCallback(() => {
    setPulling(true);
    const ended = () => setPulling(false);
    void again().then(ended, ended);
  }, [again]);
  return { pulling, pull };
}
