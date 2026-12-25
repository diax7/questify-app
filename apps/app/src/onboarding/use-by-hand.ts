import { useReduceMotion, useScreenReader } from "#src/motion/settings.ts";

/** Whether nothing may go on by itself: a phone without motion, or a screen reader that is still reading. */
export function useByHand(): boolean {
  const still = useReduceMotion() === true;
  const reader = useScreenReader() === true;
  return still || reader;
}
