import { useEffect, useRef, useState } from "react";
import { oneAtATime } from "#src/api/one-at-a-time.ts";
import { reach } from "#src/api/reach.ts";
import { useSignal } from "#src/api/signal.ts";
import { askAgainMs } from "#src/api/way-back.ts";
import { front } from "#src/platform/front.ts";

/**
 * The way out of a read that failed: its true reason, the button, and the tries the app makes by itself. The reason is
 * told anew only when a try has ended. A lost connection that comes back, noticed by any call of the app, starts a try at
 * once; when the rest of the app gets through and this read alone was lost, it tries again about every ten seconds. A
 * page that could not load for another reason says "No connection" too as soon as the whole app has none.
 */
export function useRetry(onRetry: () => unknown, busy: boolean) {
  const [lost, setLost] = useState(reach.justFailed);
  const cut = useSignal() === "lost";
  const [trying, setTrying] = useState(false);
  const latest = useRef(onRetry);
  latest.current = onRetry;
  const [retry] = useState(() =>
    oneAtATime(async () => {
      setTrying(true);
      try {
        await latest.current();
      } catch {
        // The screen still has nothing to show, which is what stands there already.
      }
      setTrying(false);
    }),
  );
  const waits = busy || trying;
  const waited = useRef(waits);
  useEffect(() => {
    if (waited.current && !waits) setLost(reach.justFailed());
    waited.current = waits;
  }, [waits]);
  useEffect(() => {
    if (cut) setLost(true);
  }, [cut]);
  useEffect(() => reach.onReturn(() => void (waited.current ? undefined : retry())), [retry]);
  useEffect(() => {
    if (!lost || waits) return;
    const timer = setInterval(() => {
      if (front.here() && !reach.lastFailed()) void retry();
    }, askAgainMs());
    return () => clearInterval(timer);
  }, [lost, waits, retry]);
  return { lost: lost || cut, waits, retry };
}
