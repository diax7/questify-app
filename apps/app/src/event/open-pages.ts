import { useIsFocused } from "expo-router";
import { useEffect, useState } from "react";

const pages = new Set<() => void>();

/**
 * Puts away the quest's page that still stands open behind the scanner, a game or My QR, once a quest has been finished
 * there: the way back then leads to the trail and not to a page that has nothing more to say.
 */
export function closeQuestPages(): void {
  for (const close of pages) close();
}

/**
 * Whether this page was put away from another screen (`over`). It is gone at once, so nobody sees it fall when they come
 * back; its host hears of it (`onClose`) when its own screen is in front again, because only then may it change its own
 * link. `inFront`: it is the page that is looked at, so what the list says now is for it to tell.
 */
export function useClosedElsewhere(
  onClose: () => void,
): Readonly<{ over: boolean; inFront: boolean }> {
  const [over, setOver] = useState(false);
  const focused = useIsFocused();
  useEffect(() => {
    const close = () => setOver(true);
    pages.add(close);
    return () => {
      pages.delete(close);
    };
  }, []);
  useEffect(() => {
    if (!over || !focused) return;
    setOver(false);
    onClose();
  }, [over, focused, onClose]);
  return { over, inFront: focused && !over };
}
