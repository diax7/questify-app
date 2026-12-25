/** Two presses closer together than this mean that drawing the page again did not help. */
const SOON_MS = 60_000;

let last = Number.NEGATIVE_INFINITY;

/**
 * "Try again" on a crash page: the first press draws the page again, a second one soon after starts the app again, for a
 * fault that sits in the app's memory. The page that is drawn again is a new one, so the last press is remembered here.
 */
export function tryAgain(
  retry: () => Promise<void>,
  restart: () => Promise<void>,
  now: number = Date.now(),
): void {
  const again = now - last < SOON_MS;
  last = now;
  void (again ? restart() : retry());
}
