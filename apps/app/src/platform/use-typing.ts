import { useEffect, useState } from "react";
import { Keyboard, Platform, useWindowDimensions } from "react-native";

/** A window this low has a keyboard in it, or as little room as if it had: a phone's browser tells it only by its height. */
const LOW = 480;

/** Whether the phone's keyboard is open: it covers the lower edge of the screen, and what the phone keeps free there. */
export function useKeyboard(): boolean {
  const [open, setOpen] = useState(() => Keyboard.isVisible());
  useEffect(() => {
    // An iPhone tells before the keyboard moves, so the page moves with it; Android tells when it is there.
    const [shows, hides] =
      Platform.OS === "ios"
        ? (["keyboardWillShow", "keyboardWillHide"] as const)
        : (["keyboardDidShow", "keyboardDidHide"] as const);
    const watchers = [
      Keyboard.addListener(shows, () => setOpen(true)),
      Keyboard.addListener(hides, () => setOpen(false)),
    ];
    return () => {
      for (const watcher of watchers) watcher.remove();
    };
  }, []);
  return open;
}

/** Whether the keyboard takes its place on the screen now, so a picture can make room for the words. */
export function useTyping(): boolean {
  const { height } = useWindowDimensions();
  return useKeyboard() || height < LOW;
}
