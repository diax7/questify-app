import type { Language } from "@questify/shared";
import type { Translate } from "#src/lib/language.ts";

/** One text in both languages, as a form holds it: "" where it is not written. */
export type Texts = Readonly<Record<Language, string>>;

/** The one language a text is written in; "none" when it is in neither, and null when it is in both. Blanks are nothing. */
export function onlyIn(texts: Texts): Language | "none" | null {
  const ar = texts.ar.trim() !== "";
  const en = texts.en.trim() !== "";
  if (ar && en) {
    return null;
  }
  return ar ? "ar" : en ? "en" : "none";
}

/** What the two fields of a text called `name` are called: "Heading (Arabic)", "Heading (English)". */
export const pairLabels = (t: Translate, name: string): Texts => ({
  ar: t("studio.pair.label", { name, language: t("layout.language.ar") }),
  en: t("studio.pair.label", { name, language: t("layout.language.en") }),
});
