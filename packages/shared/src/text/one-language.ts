import { z } from "zod";
import type { Language } from "#src/i18n/digits";

/**
 * A text for players in Arabic and English, of which one is enough (ADR-898). What is stored and sent always has words in
 * both: the language that was not written holds the other's, so no reader ever meets an empty line. A text that is the
 * same in both is therefore a text in one language, and its letters say which; a form shows it as it was written.
 */
export type BothTexts = Readonly<Record<Language, string>>;
/** A language that is not written is left out, null or blank. */
export type WrittenTexts = Readonly<{
  ar?: string | null | undefined;
  en?: string | null | undefined;
}>;

const ARABIC_LETTER = /\p{Script=Arabic}/u;

const isBlank = (text: string | null | undefined): boolean => (text ?? "").trim() === "";

/** Words in both languages: the one that is not written holds the other's. Both are "" when neither is written. */
export function filledIn({ ar, en }: WrittenTexts): BothTexts {
  const arabic = isBlank(ar) ? "" : (ar ?? "");
  const english = isBlank(en) ? "" : (en ?? "");
  return { ar: arabic || english, en: english || arabic };
}

/** The text as it was written: "" in the language that only holds the other's words. */
export function asWritten<Texts extends WrittenTexts>(texts: Texts): Texts {
  const { ar, en } = texts;
  if (typeof ar !== "string" || ar !== en) {
    return texts;
  }
  return { ...texts, ...(ARABIC_LETTER.test(ar) ? { en: "" } : { ar: "" }) };
}

type TextSchema = z.ZodType<string, string>;

/** One of the two languages: nothing, or a text its own rules accept; each broken rule is said for that language. */
const written = (schema: TextSchema) =>
  z
    .string()
    .nullish()
    .transform((text, context) => {
      if (isBlank(text)) {
        return "";
      }
      const checked = schema.safeParse(text);
      if (checked.success) {
        return checked.data;
      }
      for (const { message } of checked.error.issues) {
        context.addIssue({ code: "custom", message });
      }
      return z.NEVER;
    });

/**
 * A text in both languages as a request brings it and as it is stored: each written language keeps its own rules, one is
 * enough, and the answer has words in both. With neither written both fields are named.
 */
export const eitherLanguage = (ar: TextSchema, en: TextSchema) =>
  z
    .preprocess(
      (value) =>
        typeof value === "object" && value !== null ? asWritten(value as WrittenTexts) : value,
      z.strictObject({ ar: written(ar), en: written(en) }),
    )
    .transform((texts, context) => {
      if (texts.ar === "" && texts.en === "") {
        for (const language of ["ar", "en"]) {
          context.addIssue({
            code: "custom",
            path: [language],
            message: "is needed in one language",
            // The rest of the form is still checked: a rule over several of its fields is said beside this one.
            continue: true,
          });
        }
      }
      return filledIn(texts);
    });
