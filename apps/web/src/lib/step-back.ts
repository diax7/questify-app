/** The browser takes a step back a moment after it is asked to; one that has not come by then is asked for anew. */
const LONGEST_MS = 1_000;

/** Until when a step back is on its way. */
let onItsWay = 0;

/**
 * One step back in the browser's history, however many parts of the page ask for it at the same moment: each of them still
 * sees the drawer in the address, and a step for every one would lead off the page.
 */
export function stepBack(): void {
  if (Date.now() < onItsWay) {
    return;
  }
  onItsWay = Date.now() + LONGEST_MS;
  window.addEventListener(
    "popstate",
    () => {
      onItsWay = 0;
    },
    { once: true },
  );
  window.history.back();
}
