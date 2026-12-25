import type { Language } from "@questify/shared";
import type { TextStyle } from "react-native";
import { platform } from "#src/platform/current.ts";

/** Words by their letters alone: digits, signs and a comma belong to no language. */
const WORDS: Readonly<Record<Language, RegExp>> = {
  ar: /[\u0620-\u065F\u066E-\u06D3\u06FA-\u06FF\u0750-\u077F\uFB50-\uFDFF\uFE70-\uFEFC]+/gu,
  en: /[A-Za-z\u00C0-\u00D6\u00D8-\u00F6\u00F8-\u024F]+/gu,
};
/** Between the parts of a line this app put together itself, which runs the page's way. */
const PARTS = " · ";

/**
 * An Arabic title with a brand's name in it: it begins in Arabic and its Latin words have a large letter (Red Bull,
 * iPhone). An English sentence of this app around an Arabic name has words in small letters.
 */
const isArabicTitle = (text: string): boolean =>
  /^[^A-Za-z]*[\u0620-\u064A]/u.test(text) && !/\b[a-z]+\b/u.test(text);

const wordsIn = (text: string, language: Language): number =>
  text.match(WORDS[language])?.length ?? 0;

/** A name or a title without a word of the page's language, or an Arabic title on an English page. */
const isForeign = (text: string, page: Language): boolean =>
  !text.includes(PARTS) && (wordsIn(text, page) === 0 || (page === "en" && isArabicTitle(text)));

/**
 * The language of a text that is not written in the page's own (ADR-898: a team writes one of the two, and it shows in
 * both), or undefined for one that runs with the page. `own` says that somebody wrote all of it, with none of this app's
 * words around it: then the language of most of its words decides.
 */
export function otherLanguageOf(text: unknown, page: Language, own: boolean): Language | undefined {
  if (typeof text !== "string") {
    return undefined;
  }
  const other = page === "ar" ? "en" : "ar";
  const there = wordsIn(text, other);
  const is = own ? there > wordsIn(text, page) : there > 0 && isForeign(text, page);
  return is ? other : undefined;
}

/** A line begins on the page's own side. In an Arabic app a phone reads "left" as that side, and a browser does not. */
export const beginning = (rtl: boolean): TextStyle => ({
  textAlign: platform === "web" && rtl ? "right" : "left",
});

/**
 * How such a text is drawn: its full stop at its end and, where it is too long, cut at its end. It begins on the page's
 * side all the same, in line with its picture, its heading and what stands around it.
 */
export const runsAs = (language: Language, page: Language): TextStyle => ({
  writingDirection: language === "ar" ? "rtl" : "ltr",
  ...beginning(page === "ar"),
});

/**
 * What a screen reader needs to say it in its own language. The browser would also take the sides of `start` and `end`
 * from that language, so it is told the page's: the room beside a title stays where it is.
 */
export const spokenAs = (language: Language, page: Language): object =>
  platform === "web"
    ? { lang: language, dir: page === "ar" ? "rtl" : "ltr" }
    : { accessibilityLanguage: language };
