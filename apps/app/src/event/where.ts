import type { Language } from "@questify/shared";
import { textIn, type Bilingual } from "#src/i18n/text.ts";

/** What Arabic writes as one with the word after it: «بجدة», «والرياض». */
const JOINED = ["ب", "ل", "ك", "و", "ف"];

/** What is often left out of a city's name: the "Al" of "Al Khobar", and the second word of «مكة المكرمة». */
const LEFT_OUT = new Set(["", "al", "المكرمه"]);

/** The words of a name as they are compared: without the signs over them, a hamza, and what is often left out. */
const wordsOf = (text: string): readonly string[] =>
  text
    .toLowerCase()
    .replace(/[\u0640\u064B-\u0652]/gu, "")
    .replace(/[أإآ]/gu, "ا")
    .replace(/ة/gu, "ه")
    .replace(/ى/gu, "ي")
    .split(/[^\p{L}\p{N}]+/u)
    .filter((word) => !LEFT_OUT.has(word));

/** Whether a word of the place is this part of the city's name; only its first part has something joined to it. */
const isPart = (word: string | undefined, part: string, first: boolean): boolean =>
  word === part || (first && JOINED.some((letter) => word === letter + part));

/** Whether a place says already which city it is in: "Pearl Marina, Jeddah", «وسط الرياض». */
function names(place: string, city: string): boolean {
  const [said, name] = [wordsOf(place), wordsOf(city)];
  return (
    name.length > 0 &&
    said.some((_, at) => name.every((part, step) => isPart(said[at + step], part, step === 0)))
  );
}

/**
 * Where an event is, on one line: its city, then its place. A place that names the city itself says it for both, also in
 * the other language. Every screen that knows an event's city writes it with this.
 */
export function whereText(
  { city, venue }: Readonly<{ city: Bilingual | null; venue: Bilingual }>,
  language: Language,
): string {
  const place = textIn(venue, language);
  const town = city === null ? "" : textIn(city, language);
  const said = [city?.ar, city?.en].some((name) => name != null && names(place, name));
  return [said ? "" : town, place].filter((text) => text !== "").join(" · ");
}
