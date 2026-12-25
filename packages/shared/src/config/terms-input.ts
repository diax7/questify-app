import { z } from "zod";
import { CURRENCY_ICONS, DEFAULT_TERMS, TERM_MAX, type EventTerms, type Word } from "./terms";
import type { Validation } from "./validate";

// Digits of any script would clash with the number beside the word; control, line-break and bidi override or isolate
// characters would reorder or break the line; braces would read as a message placeholder.
const FORBIDDEN = /[\p{Nd}\p{Cc}\u2028\u2029\u202A-\u202E\u2066-\u2069{}]/u;

const form = z
  .string()
  .trim()
  .min(1, "must not be blank")
  .max(TERM_MAX, `must be at most ${TERM_MAX} characters`)
  .refine((value) => !FORBIDDEN.test(value), "must hold no digits, braces or control characters");
const forms = z.strictObject({ one: form, many: form });
const word = z.strictObject({ ar: forms, en: forms });
const icon = z.enum(CURRENCY_ICONS);

const currency = z
  .strictObject({ icon: icon.optional(), ar: forms.optional(), en: forms.optional() })
  .superRefine((value, context) => {
    if ((value.ar === undefined) !== (value.en === undefined)) {
      const missing = value.ar === undefined ? "ar" : "en";
      context.addIssue({
        code: "custom",
        path: [missing],
        message: "is required with the other language",
      });
    }
  });

const termsShape = z.strictObject({
  currency: currency.optional(),
  player: word.optional(),
  operator: word.optional(),
  quest: word.optional(),
  category: word.optional(),
});

/** What an organizer saves: a word left out keeps the default, and the icon may be saved on its own. */
export type EventTermsInput = z.infer<typeof termsShape>;

/**
 * Checks the words an organizer saves. A word is named in both languages, each with both forms, or left out; every
 * form is trimmed and 1 to 30 characters, with no digits, braces, control or bidi override characters.
 */
export function validateEventTerms(input: unknown): Validation<EventTermsInput> {
  const parsed = termsShape.safeParse(input);
  if (parsed.success) {
    return { ok: true, value: parsed.data };
  }
  return {
    ok: false,
    issues: parsed.error.issues.map((issue) => ({
      path: issue.path.map(String).join("."),
      message: issue.message,
    })),
  };
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

// Loose, unlike the save: a newer server may add keys (they are dropped), and only a wholly usable word is kept.
const looseForms = z.object({ one: form, many: form });
const looseWord = z.object({ ar: looseForms, en: looseForms });

const readWord = (value: unknown, fallback: Word): Word =>
  looseWord.safeParse(value).data ?? fallback;

/**
 * Reads stored or received words tolerantly: each word that is wholly usable is kept, and anything missing or damaged
 * is the default, so one bad value never empties a label (F-282).
 */
export function readEventTerms(value: unknown): EventTerms {
  const stored = isRecord(value) ? value : {};
  const storedCurrency = isRecord(stored["currency"]) ? stored["currency"] : {};
  const storedIcon = icon.safeParse(storedCurrency["icon"]);
  return {
    currency: {
      ...readWord(storedCurrency, DEFAULT_TERMS.currency),
      icon: storedIcon.success ? storedIcon.data : DEFAULT_TERMS.currency.icon,
    },
    player: readWord(stored["player"], DEFAULT_TERMS.player),
    operator: readWord(stored["operator"], DEFAULT_TERMS.operator),
    quest: readWord(stored["quest"], DEFAULT_TERMS.quest),
    category: readWord(stored["category"], DEFAULT_TERMS.category),
  };
}
