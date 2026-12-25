import { useEffect, useRef } from "react";
import { AppState } from "react-native";
import { oneAtATime } from "#src/api/one-at-a-time.ts";

/** Runs again and again for as long as `ms` is set and the app is in front, and never two at once. */
export function useEvery(ms: number | null, run: () => Promise<unknown>): void {
  const latest = useRef(run);
  latest.current = run;
  useEffect(() => {
    if (ms === null) return;
    const turn = oneAtATime(() => latest.current());
    const timer = setInterval(() => {
      if (AppState.currentState === "active") void turn();
    }, ms);
    return () => clearInterval(timer);
  }, [ms]);
}

/** Whether the page is still there when an answer comes. */
export function useHere(): { readonly current: boolean } {
  const here = useRef(true);
  useEffect(() => {
    here.current = true;
    return () => {
      here.current = false;
    };
  }, []);
  return here;
}
