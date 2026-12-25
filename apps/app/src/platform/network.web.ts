import { browser } from "#src/platform/browser.ts";

/** The browser says at once when the network goes, and when there may be one again. */
export function onNetwork(listener: (there: boolean) => void): () => void {
  const page = browser();
  const gone = () => listener(false);
  const there = () => listener(true);
  page.addEventListener?.("offline", gone);
  page.addEventListener?.("online", there);
  return () => {
    page.removeEventListener?.("offline", gone);
    page.removeEventListener?.("online", there);
  };
}
