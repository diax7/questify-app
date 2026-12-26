import type { Language } from "@questify/shared";
import { PUBLIC_TEXT_KEYS } from "#src/lib/public-text-keys.ts";
import { textOf, type Texts } from "#src/lib/texts.ts";

const textsIn = (language: Language): Texts =>
  Object.fromEntries(PUBLIC_TEXT_KEYS.map((key) => [key, textOf(key, language)]));

/**
 * The texts that every page brings along in its own document (the root layout): the ones the public pages name, in the
 * page's language. The pages of a team bring the whole table as well (`AllTexts`). `public-texts.test.ts` finds the keys
 * in the imports of the pages and writes them down.
 */
export const PUBLIC_TEXTS: Readonly<Record<Language, Texts>> = {
  ar: textsIn("ar"),
  en: textsIn("en"),
};
