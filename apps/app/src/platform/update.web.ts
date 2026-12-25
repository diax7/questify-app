import type { Outdated } from "#src/api/outdated.ts";
import { browser } from "#src/platform/browser.ts";

const TRIED_KEY = "questify.reloadedFor";

/** Not used in the browser, where a new version is one reload away. */
export const waysToStore = (): readonly string[] => [];

/** The page the person is on. What stands behind a `#` is left out: a browser does not load a page again for that alone. */
export const addressNow = (): string | undefined => browser().location?.href?.replace(/#.*$/u, "");

/** Opens a page again with the newest build: its server never lets a browser keep the page itself. */
function loadAgain(address: string | undefined): void {
  const { location } = browser();
  if (address === undefined) location?.reload();
  else location?.replace?.(address);
}

/**
 * A page left open for days runs an old build: one reload brings the new one (Q-756). Once for each version, and never
 * when the page cannot remember that it tried: a server that still refuses the new build must not make it reload for ever.
 */
export function updateAtOnce({ minimumVersion }: Outdated, address: string | undefined): void {
  try {
    const memory = browser().sessionStorage;
    if (memory === undefined || memory.getItem(TRIED_KEY) === minimumVersion) return;
    memory.setItem(TRIED_KEY, minimumVersion);
  } catch {
    // Storage is blocked (a private window): the button is still there.
    return;
  }
  loadAgain(address);
}

export function openUpdate(_refusal: Outdated, address: string | undefined): Promise<void> {
  loadAgain(address);
  return Promise.resolve();
}
