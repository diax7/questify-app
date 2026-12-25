import { useIsFocused } from "expo-router";
import { useCallback, useRef } from "react";
import { useAndroidBack } from "#src/platform/use-android-back.ts";

/**
 * Android's Back does here what a tap does: it clears the answer, or goes one step back, and the page stays. Under
 * another page it leaves the press to that one.
 */
export function useStepBack(step: () => void): void {
  const focused = useIsFocused();
  const latest = useRef({ step, focused });
  latest.current = { step, focused };
  useAndroidBack(
    useCallback(() => {
      if (!latest.current.focused) return false;
      latest.current.step();
      return true;
    }, []),
  );
}
