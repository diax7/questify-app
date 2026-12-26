import { useEffect, useState } from "react";
import { reach } from "#src/api/reach.ts";
import { beat } from "#src/motion/timing.ts";
import { platform } from "#src/platform/current.ts";

/** The longest wait between two tries, as a multiple of the first. */
const LONGEST = 8;

/**
 * A browser gives a picture up that it could not fetch once, and its place would stay empty for good. Drawn under a new
 * `key` it is asked for again: as soon as the connection is back, else after a few seconds, and later each time. On a phone
 * every picture lies in the app.
 */
export function useAgain() {
  const [{ tries, failed }, setLoad] = useState({ tries: 0, failed: false });
  useEffect(() => {
    if (!failed) return undefined;
    const again = () => setLoad((now) => ({ tries: now.tries + 1, failed: false }));
    const timer = setTimeout(again, beat.bones * Math.min(LONGEST, 2 ** tries));
    const quiet = reach.onReturn(again);
    return () => {
      clearTimeout(timer);
      quiet();
    };
  }, [failed, tries]);
  const onError = () => setLoad((now) => ({ ...now, failed: true }));
  return platform === "web" ? { key: tries, onError } : { key: 0 };
}
