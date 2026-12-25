import { toInstant } from "@questify/shared";
import { isTime } from "#src/lib/wall-clock.ts";

/** What is typed in a form, as the live phone beside it is told it. */

/** A text in both languages as the server would keep it: an empty one is none. */
export const typedText = (ar: string, en: string) => ({
  ar: ar.trim() === "" ? null : ar,
  en: en.trim() === "" ? null : en,
});

/** A time of the event's own clock; null while it is not a whole one. */
export const typedTime = (local: string, zone: string): string | null =>
  isTime(local) ? toInstant(local, zone).toISOString() : null;
