"use client";

import { useEffect, useState } from "react";

/**
 * The seconds left of a wait the server asked for, counting down to 0. It measures against the clock, so a tab that
 * slept is right again at once.
 */
export function useWait(seconds: number | null): number {
  const [left, setLeft] = useState(seconds ?? 0);
  useEffect(() => {
    const ends = performance.now() + (seconds ?? 0) * 1000;
    const tick = () => setLeft(Math.max(0, Math.ceil((ends - performance.now()) / 1000)));
    tick();
    if (seconds === null) return undefined;
    const timer = setInterval(tick, 1000);
    return () => clearInterval(timer);
  }, [seconds]);
  return left;
}
