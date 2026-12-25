import { browser } from "#src/platform/browser.ts";

/** The browser's clipboard. It can refuse, as when the page is not in front; the text then stays selectable. */
export async function copyText(text: string): Promise<boolean> {
  const clipboard = browser().navigator?.clipboard;
  if (clipboard === undefined) return false;
  return clipboard.writeText(text).then(
    () => true,
    () => false,
  );
}
