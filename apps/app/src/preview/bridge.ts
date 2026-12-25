import {
  phoneMessage,
  readDashboardMessage,
  type DashboardMessage,
  type PhoneMessage,
} from "@questify/shared";
import type { Page } from "#src/preview/page.ts";

export type Bridge = Readonly<{
  say: (message: PhoneMessage) => void;
  /** Told of every message from the dashboard, until the returned function is called. */
  listen: (listener: (message: DashboardMessage) => void) => () => void;
}>;

/**
 * The only way in and out of the preview. It hears nobody but the window that frames it, on this site's own origin, and
 * drops whatever is not one of the dashboard's messages.
 */
export function createBridge(
  window: Pick<Page, "parent" | "location" | "addEventListener">,
): Bridge {
  const listeners = new Set<(message: DashboardMessage) => void>();
  window.addEventListener("message", (event) => {
    if (event.source !== window.parent || event.origin !== window.location.origin) return;
    const message = readDashboardMessage(event.data);
    if (message === undefined) return;
    for (const listener of listeners) listener(message);
  });
  return {
    say: (message) => window.parent.postMessage(phoneMessage(message), window.location.origin),
    listen: (listener) => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
  };
}
