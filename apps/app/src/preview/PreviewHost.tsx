import type { LivePhone } from "#src/preview/phone.ts";

/** An installed app has nothing of the organizer's live phone in it (`PreviewHost.web.tsx`). */
export const PreviewHost: (props: Readonly<{ phone: LivePhone | undefined }>) => null = () => null;
