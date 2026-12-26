import { useEffect, useRef, useState } from "react";
import { TextInput, type View } from "react-native";
import { beat } from "#src/motion/timing.ts";
import { useKeyboard } from "#src/platform/use-typing.ts";

/** After this the page has made room for the keyboard, and the picture over it has folded. */
const SETTLED = 2 * beat.arrive;

/**
 * Keeps the field a person types in above the keyboard. An iPhone opens the keyboard over the page and leaves the field
 * where it stood, which may be under the bar with the page's button. What it gives belongs on the box around all that
 * scrolls: a field tells everything around it that it was entered, so a page moves for its own fields and never for one
 * of the sheet that lies over it.
 */
export function useFieldInView(bring: (part: View, how: "whole") => void) {
  const open = useKeyboard();
  const entries = useRef(0);
  /** Which entry into a field of this page it is; 0 while nobody types here. */
  const [entry, setEntry] = useState(0);
  useEffect(() => {
    if (!open || entry === 0) return undefined;
    const timer = setTimeout(() => {
      const field = TextInput.State.currentlyFocusedInput();
      if (field) bring(field as unknown as View, "whole");
    }, SETTLED);
    return () => clearTimeout(timer);
  }, [open, entry, bring]);
  return {
    onFocus: () => {
      entries.current += 1;
      setEntry(entries.current);
    },
    onBlur: () => setEntry(0),
  } as const;
}
