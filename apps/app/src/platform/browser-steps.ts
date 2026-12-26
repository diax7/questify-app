import { createMemoryHistory as routersOwn } from "expo-router/build/fork/createMemoryHistory";
import { browser } from "#src/platform/browser.ts";

/** For how long the browser may owe the answer to one of the app's own steps. */
const PATIENCE_MS = 2000;

/**
 * The router's view of the browser's history, which takes this file in place of its own (`metro.config.js`). A step back
 * inside the app is a step in the browser too, and the browser says later that it was made. The router waits a tenth of a
 * second for that; what comes after it counts as a tap on the browser's own Back, and the page is built anew, in the
 * middle of a join for example. On a slow phone it does come later, so here the app's own step is waited for.
 */
export function createMemoryHistory(): ReturnType<typeof routersOwn> {
  const page = browser();
  const history = routersOwn();
  const step = history.go.bind(history);
  const listen = history.listen.bind(history);
  let owed = false;

  /** Settles with the browser's answer to the step that goes out now. */
  const answer = () =>
    new Promise<void>((resolve) => {
      owed = true;
      const done = () => {
        clearTimeout(timer);
        page.removeEventListener?.("popstate", done);
        owed = false;
        resolve();
      };
      const timer = setTimeout(done, PATIENCE_MS);
      page.addEventListener?.("popstate", done);
    });

  return Object.assign(history, {
    go: (n: number) => {
      const made = step(n);
      if (made === undefined) return undefined;
      const answered = answer();
      return made.then(() => answered);
    },
    // The router's own listener hears the browser before `done` does, so the step still counts as owed there.
    listen: (listener: () => void) =>
      listen(() => {
        if (!owed) listener();
      }),
  });
}
