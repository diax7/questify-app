import type { Language } from "@questify/shared";
import { isolate, translatorFor } from "#src/lib/language.ts";

/** A player's name as a list shows it: `@username`, or "Deleted account" for a deleted one (T-217, FR-1739). */
export function handleOf(username: string | null, language: Language): string {
  return username === null ? translatorFor(language)("player.deleted") : `@${username}`;
}

/** The same inside a sentence: kept whole, so an Arabic one does not move the "@" to the end of the name. */
export const handleIn = (username: string | null, language: Language): string =>
  isolate(handleOf(username, language));
