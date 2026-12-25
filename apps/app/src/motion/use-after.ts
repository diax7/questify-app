import { useEffect, useState } from "react";
import { useReduceMotion } from "#src/motion/settings.ts";

/** Turns true `ms` after `start` did, and at once without motion: the next step of a moment that plays by itself. */
export function useAfter(start: boolean, ms: number): boolean {
  const moves = useReduceMotion() === false;
  const [due, setDue] = useState(false);
  useEffect(() => {
    if (!start || !moves) return undefined;
    const timer = setTimeout(() => setDue(true), ms);
    return () => clearTimeout(timer);
  }, [start, moves, ms]);
  return start && (due || !moves);
}
