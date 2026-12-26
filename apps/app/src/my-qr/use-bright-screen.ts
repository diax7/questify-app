import { useIsFocused } from "expo-router";
import { useEffect } from "react";
import { brighten, restore } from "#src/platform/brightness.ts";
import { front } from "#src/platform/front.ts";

/**
 * Makes the screen as bright as the phone allows while a person holds this page up to be scanned, and puts it back when they
 * leave the page or the app.
 */
export function useBrightScreen(): void {
  const looked = useIsFocused();
  useEffect(() => {
    if (!looked) return undefined;
    if (front.here()) brighten();
    const stop = front.onChange((here) => (here ? brighten() : restore()));
    return () => {
      stop();
      restore();
    };
  }, [looked]);
}
