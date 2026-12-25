/**
 * Fired on the window when the browser's Back or Forward button was pressed inside the app, before the router follows it.
 * Cancel it (`preventDefault`) and the router does not follow: the page stays, and can ask first (`use-leave-guard.ts`).
 */
export const BACK_PRESSED = "questify:back";

/**
 * Makes `BACK_PRESSED`. The browser calls the listeners of a history step in the order they were added, and the router
 * follows the step in its own, so this one must be there before the router starts: `instrumentation-client.ts` calls it.
 */
export function announceBack(): void {
  window.addEventListener("popstate", (step) => {
    if (!window.dispatchEvent(new Event(BACK_PRESSED, { cancelable: true }))) {
      step.stopImmediatePropagation();
    }
  });
}
