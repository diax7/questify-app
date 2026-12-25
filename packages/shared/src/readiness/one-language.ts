import { z } from "zod";
import { termsAsWritten } from "#src/config/terms-in-both";
import { readEventTerms } from "#src/config/terms-input";
import { readEventTexts } from "#src/config/texts";
import { asWritten } from "#src/text/one-language";

/**
 * The things of an event whose words for players stand in one language only (ADR-898), as its team reads them before the
 * start. One thing is one place where the other language can be written: a quest with its questions, a reward, the prize
 * desk. It is never an error; the words show to everybody as they are.
 */
export const ONE_LANGUAGE_PLACES = [
  "details",
  "quest",
  "stage",
  "goal",
  "layout",
  "words",
  "session",
  "map",
  "pin",
  "sponsor",
  "question",
  "reward",
  "souvenir",
  "shop",
  "desk",
  "prize",
  "questItem",
  "rules",
] as const;
export type OneLanguagePlace = (typeof ONE_LANGUAGE_PLACES)[number];

/** The most things one answer names; `total` counts them all. */
export const ONE_LANGUAGE_MAX = 200;

const thingSchema = z.strictObject({
  place: z.enum(ONE_LANGUAGE_PLACES),
  /** The thing's own id; null for what an event has once (its details, its words). */
  id: z.uuid().nullable(),
  /** What the organizer calls it, as it was written; null for what an event has once. */
  name: z.strictObject({ ar: z.string().nullable(), en: z.string().nullable() }).nullable(),
});

export const oneLanguageSchema = z.strictObject({
  total: z.int().nonnegative(),
  things: z.array(thingSchema).max(ONE_LANGUAGE_MAX),
});
export type OneLanguage = z.infer<typeof oneLanguageSchema>;
export type OneLanguageThing = OneLanguage["things"][number];

const isWord = (value: unknown): value is string | null | undefined =>
  typeof value === "string" || (value ?? null) === null;
const isWritten = (value: string | null | undefined): boolean => (value ?? "").trim() !== "";

/**
 * Whether anything in here is a text in one language: a pair `{ar, en}` of which exactly one is written, however deep it
 * stands (the choices of a quiz, the cards of a page). A pair with neither is no text yet.
 */
export function hasOneLanguage(value: unknown): boolean {
  if (typeof value !== "object" || value === null) {
    return false;
  }
  const { ar, en } = value as Readonly<{ ar?: unknown; en?: unknown }>;
  if (("ar" in value || "en" in value) && isWord(ar) && isWord(en)) {
    return isWritten(ar) !== isWritten(en);
  }
  return Object.values(value).some(hasOneLanguage);
}

/**
 * The event's own words and the names it gave the bar, from what is stored. Those are always filled in both languages, so
 * a word that is the same in both was written once.
 */
export function wordsInOneLanguage(stored: Readonly<{ terms: unknown; texts: unknown }>): boolean {
  const terms = termsAsWritten(readEventTerms(stored.terms));
  const words = [terms.currency, terms.player, terms.operator, terms.quest, terms.category];
  const texts = readEventTexts(stored.texts);
  const keys = new Set([...Object.keys(texts.ar), ...Object.keys(texts.en)]);
  return hasOneLanguage([
    ...words.flatMap(({ ar, en }) => [
      { ar: ar.one, en: en.one },
      { ar: ar.many, en: en.many },
    ]),
    ...[...keys].map((key) => asWritten({ ar: texts.ar[key], en: texts.en[key] })),
  ]);
}
