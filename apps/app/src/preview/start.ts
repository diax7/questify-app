import type { LivePhone } from "#src/preview/phone.ts";

/** An installed app is never the organizer's live phone: that is a page in a frame (`start.web.ts`). */
export const preview: LivePhone | undefined = undefined;
