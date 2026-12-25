import type { Language } from "#src/i18n/digits";
import { asWritten, filledIn, type WrittenTexts } from "#src/text/one-language";
import type { EventTerms, Word } from "./terms";

const WORDS = ["currency", "player", "operator", "quest", "category"] as const;
const FORMS = ["one", "many"] as const;

type Forms = Record<string, unknown>;

const isRecord = (value: unknown): value is Forms =>
  typeof value === "object" && value !== null && !Array.isArray(value);

const isWritten = (texts: Record<Language, unknown>): texts is WrittenTexts & typeof texts =>
  Object.values(texts).every((text) => typeof text === "string" || (text ?? null) === null);

/** The forms of a word in both languages: each that is not written in one of them holds the other's. */
function formsInBoth(ar: Forms, en: Forms): Record<Language, Forms> {
  const both = { ar: { ...ar }, en: { ...en } };
  for (const form of FORMS) {
    const texts = { ar: ar[form], en: en[form] };
    if (isWritten(texts)) {
      const filled = filledIn(texts);
      both.ar[form] = filled.ar;
      both.en[form] = filled.en;
    }
  }
  return both;
}

/** One word with its forms in both languages. What names nothing, or is no word, stays as it is. */
function wordInBoth(word: unknown): unknown {
  if (!isRecord(word) || (word["ar"] === undefined && word["en"] === undefined)) {
    return word;
  }
  const { ar = {}, en = {} } = word;
  return isRecord(ar) && isRecord(en) ? { ...word, ...formsInBoth(ar, en) } : word;
}

/**
 * An event's words with one language enough (ADR-898): form for form, the language that is not written holds the other's.
 * They are filled before they are checked (`validateEventTerms`), so what is stored always has every form in both.
 */
export function termsInBoth<Terms>(terms: Terms): Terms {
  if (!isRecord(terms)) {
    return terms;
  }
  const filled = WORDS.filter((word) => word in terms).map((word) => [
    word,
    wordInBoth(terms[word]),
  ]);
  return { ...terms, ...Object.fromEntries(filled) };
}

function wordAsWritten<One extends Word>(word: One): One {
  const one = asWritten({ ar: word.ar.one, en: word.en.one });
  const many = asWritten({ ar: word.ar.many, en: word.en.many });
  return { ...word, ar: { one: one.ar, many: many.ar }, en: { one: one.en, many: many.en } };
}

/** An event's words as they were written, for the form: "" in the language that only holds the other's. */
export const termsAsWritten = (terms: EventTerms): EventTerms => ({
  currency: wordAsWritten(terms.currency),
  player: wordAsWritten(terms.player),
  operator: wordAsWritten(terms.operator),
  quest: wordAsWritten(terms.quest),
  category: wordAsWritten(terms.category),
});
