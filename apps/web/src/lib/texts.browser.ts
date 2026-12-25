import type { Language, MessageKey, Messages } from "@questify/shared";
import type { Texts } from "#src/lib/texts.ts";

/**
 * The browser's half of `texts.ts`: the texts this page brought along. All 6,700 of them in both languages are 177 KB
 * packed, and a guest's phone in a crowded hall needs about 400 of them in one language.
 */
const brought: Record<Language, Texts> = { ar: {}, en: {} };
let table: Messages | undefined;

/** A text that is not here is left out and named in the browser's log: its key would tell a guest nothing. */
export function textOf(key: MessageKey, language: Language): string {
  const text = table === undefined ? brought[language][key] : (table[key]?.[language] ?? key);
  if (text !== undefined) {
    return text;
  }
  // oxlint-disable-next-line no-console -- the only place where a text that is missing in a browser shows.
  console.error(
    `The text "${key}" (${language}) did not come with this page: see lib/public-texts.ts.`,
  );
  return "";
}

export function keepTexts(language: Language, texts: Texts): void {
  brought[language] = texts;
}

export function keepAllTexts(all: Messages): void {
  table = all;
}
