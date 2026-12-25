import { browser } from "#src/platform/browser.ts";
import type { ShareEnd } from "#src/platform/share.ts";

/** A phone's browser has a share sheet; many a desktop browser has none. */
export const canShare = (): boolean => typeof browser().navigator?.share === "function";

/** Opens the browser's share sheet with a text. It resolves with nothing once it was shared, and rejects when it was not. */
export async function openShareSheet(text: string): Promise<ShareEnd> {
  const { navigator } = browser();
  if (navigator?.share === undefined) return "failed";
  try {
    await navigator.share({ text });
    return "shared";
  } catch (error) {
    return error instanceof Error && error.name === "AbortError" ? "closed" : "failed";
  }
}
