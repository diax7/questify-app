import type { Language } from "@questify/shared";

/** An event inside the app: the app reads the public link's path after its own name (`src/join/deep-link.ts`). */
export const appLink = (code: string, language: Language): string =>
  `questify://${language}/e/${code}`;

/** An event's rehearsal inside the app, for a QR code that the app's own scanner or a phone's camera reads. */
export const rehearsalLink = (code: string): string => `questify://rehearsal/${code}`;
