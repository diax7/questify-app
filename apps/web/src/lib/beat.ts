/** A page shown again reads at once, but not more often than this when someone goes back and forth between tabs. */
const SOON_MS = 10_000;

type Page = Pick<Document, "addEventListener" | "removeEventListener" | "visibilityState">;
type Network = Pick<Window, "addEventListener" | "removeEventListener">;

/**
 * Calls `tick` every `everyMs` while the page is looked at, never in a hidden tab, and at once when the tab is shown
 * again or the network comes back. Returns the way to stop it.
 */
export function startBeat(
  tick: () => void,
  everyMs: number,
  page: Page = document,
  network: Network = window,
): () => void {
  let last = Date.now();
  const beat = () => {
    last = Date.now();
    tick();
  };
  const timer = setInterval(() => {
    if (page.visibilityState === "visible") {
      beat();
    }
  }, everyMs);
  const back = () => {
    if (page.visibilityState === "visible" && Date.now() - last >= Math.min(everyMs, SOON_MS)) {
      beat();
    }
  };
  page.addEventListener("visibilitychange", back);
  network.addEventListener("online", back);
  return () => {
    clearInterval(timer);
    page.removeEventListener("visibilitychange", back);
    network.removeEventListener("online", back);
  };
}
