import { MESSAGES, type Language, type MessageKey, type Messages } from "@questify/shared";

/** The texts a page brings along in its own language, by their keys. */
export type Texts = Readonly<Record<string, string>>;

/**
 * Where `translatorFor` finds a text. This is the server's half: it has every text at hand, so it keeps nothing. A
 * browser gets `texts.browser.ts` in its place (`imports` in package.json), which only has what its page brought along.
 */
export const textOf = (key: MessageKey, language: Language): string =>
  (MESSAGES as Messages)[key]?.[language] ?? key;

/** Keeps the texts a public page brings along (`PublicTexts`). */
export function keepTexts(_language: Language, _texts: Texts): void {}

/** Keeps the whole table, for the pages of a team (`AllTexts`). */
export function keepAllTexts(_table: Messages): void {}
