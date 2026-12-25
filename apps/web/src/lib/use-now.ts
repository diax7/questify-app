"use client";

import { useEffect, useState } from "react";
import { startBeat } from "#src/lib/beat.ts";

const EVERY_MS = 30_000;

/**
 * The time on this device, right to half a minute. Null on the server and in the first drawing, so a text that depends
 * on the clock ("Ends in 3 hr") never differs between the two.
 */
export function useNow(): number | null {
  const [now, setNow] = useState<number | null>(null);
  useEffect(() => {
    setNow(Date.now());
    return startBeat(() => setNow(Date.now()), EVERY_MS);
  }, []);
  return now;
}
