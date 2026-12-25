import type { Page } from "#src/preview/page.ts";

const own = (value: unknown) => ({ configurable: true, value });

/**
 * Keeps the phone's steps inside the frame. A step in a frame's own history is a step of the whole tab, so without this the
 * organizer's Back button would walk through the phone before it left their page; and Safari refuses to change the
 * address of a page that has no origin. The router reads `state` and waits for `popstate`, and both work as in a tab.
 */
export function keepHistoryInside(window: Pick<Page, "history" | "dispatchEvent" | "Event">): void {
  let steps: unknown[] = [null];
  let at = 0;
  const go = (by = 0): void => {
    const next = at + by;
    if (by === 0 || next < 0 || next >= steps.length) return;
    at = next;
    // A browser tells of it a moment later, once the caller has finished.
    setTimeout(() => window.dispatchEvent(new window.Event("popstate")), 0);
  };
  Object.defineProperties(window.history, {
    state: { configurable: true, get: () => steps[at] },
    length: { configurable: true, get: () => steps.length },
    pushState: own((state: unknown) => {
      steps = [...steps.slice(0, at + 1), state];
      at = steps.length - 1;
    }),
    replaceState: own((state: unknown) => {
      steps[at] = state;
    }),
    go: own(go),
    back: own(() => go(-1)),
    forward: own(() => go(1)),
  });
}
