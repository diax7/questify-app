import {
  EVENT_TEXT_KEYS,
  asWritten,
  filledIn,
  validateEventTexts,
  type BothTexts,
  type EventTextKey,
  type EventTexts,
  type Language,
} from "@questify/shared";
import { otherLanguage } from "#src/lib/language.ts";

export const TEXT_LANGUAGES = ["ar", "en"] as const satisfies readonly Language[];

/** What the page holds while the owner types: every approved label in both languages, "" for one left to the platform. */
export type TextsDraft = Readonly<Record<Language, Readonly<Record<EventTextKey, string>>>>;

const blankRow = (): Record<EventTextKey, string> =>
  Object.fromEntries(EVENT_TEXT_KEYS.map((key) => [key, ""])) as Record<EventTextKey, string>;

/** The draft for the texts the event holds: each as it was written, with a blank for every label it did not rename. */
export function draftOf(texts: EventTexts): TextsDraft {
  const draft = { ar: blankRow(), en: blankRow() };
  for (const key of EVENT_TEXT_KEYS) {
    const { ar, en } = asWritten({ ar: texts.ar[key] ?? "", en: texts.en[key] ?? "" });
    draft.ar[key] = ar;
    draft.en[key] = en;
  }
  return draft;
}

/** A label in both languages, trimmed: one that is not written holds the other's (ADR-898); "" in both when neither is. */
export const nameInBoth = (draft: TextsDraft, key: EventTextKey): BothTexts =>
  filledIn({ ar: draft.ar[key].trim(), en: draft.en[key].trim() });

/** The body to save: the labels with something typed; one with nothing is left out and returns to the platform's text. */
export function bodyOf(draft: TextsDraft): Record<Language, Record<string, string>> {
  const body: Record<Language, Record<string, string>> = { ar: {}, en: {} };
  for (const key of EVENT_TEXT_KEYS) {
    const { ar, en } = nameInBoth(draft, key);
    if (ar !== "") {
      body.ar[key] = ar;
      body.en[key] = en;
    }
  }
  return body;
}

export function withText(
  draft: TextsDraft,
  language: Language,
  key: EventTextKey,
  text: string,
): TextsDraft {
  return { ...draft, [language]: { ...draft[language], [key]: text } };
}

/** Whether the event renamed this label in either language. */
export const isRenamed = (draft: TextsDraft, key: EventTextKey): boolean =>
  TEXT_LANGUAGES.some((language) => draft[language][key].trim() !== "");

/** Whether the draft saves anything different from what the event holds. */
export function differs(a: TextsDraft, b: TextsDraft): boolean {
  return JSON.stringify(bodyOf(a)) !== JSON.stringify(bodyOf(b));
}

/** The first field the server's own check would refuse (a bracketed name the label does not have), or null. */
export function problemOf(
  draft: TextsDraft,
): Readonly<{ key: EventTextKey; language: Language }> | null {
  const checked = validateEventTexts(bodyOf(draft));
  if (checked.ok) {
    return null;
  }
  const [language, ...rest] = (checked.issues[0]?.path ?? "").split(".");
  const key = EVENT_TEXT_KEYS.find((candidate) => candidate === rest.join("."));
  if (key === undefined || (language !== "ar" && language !== "en")) {
    return null;
  }
  // The language that only holds the other's words is not where they are put right.
  return { key, language: draft[language][key].trim() === "" ? otherLanguage(language) : language };
}
