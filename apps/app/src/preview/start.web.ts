import { page } from "#src/preview/page.ts";
import { startPreview } from "#src/preview/phone.ts";

/**
 * The line to the organizer's dashboard when this page is the live phone in it; undefined in the app as always. The root
 * layout and whatever reads the browser's storage while it loads import this file first.
 */
export const preview = startPreview(page());
