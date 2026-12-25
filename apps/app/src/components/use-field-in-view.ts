import { useEffect } from "react";
import { TextInput, type View } from "react-native";
import { useBring } from "#src/components/PageBody.tsx";
import { beat } from "#src/motion/timing.ts";
import { useKeyboard } from "#src/platform/use-typing.ts";

/** After this the page has made room for the keyboard, and the picture over it has folded. */
const SETTLED = 2 * beat.arrive;

/**
 * Keeps the field a person types in above the keyboard. An iPhone opens the keyboard over the page and leaves the field
 * where it stood, which may be under the bar with the page's button.
 */
export function useFieldInView(): void {
  const bring = useBring();
  const open = useKeyboard();
  useEffect(() => {
    if (!open) return undefined;
    const timer = setTimeout(() => {
      const field = TextInput.State.currentlyFocusedInput();
      if (field) bring(field as unknown as View, "whole");
    }, SETTLED);
    return () => clearTimeout(timer);
  }, [open, bring]);
}
