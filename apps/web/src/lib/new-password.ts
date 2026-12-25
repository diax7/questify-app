import type { Language, MessageKey } from "@questify/shared";
import type { Translate } from "#src/lib/language.ts";
import { describeProblem, errorCodeOf } from "#src/lib/sign-in-errors.ts";

/** The fewest characters of a password, as the API takes it (its password.ts). */
export const PASSWORD_LEAST = 12;

/** What is wrong with a new password or with its repetition, each for its own field. */
export type NewPasswordErrors = Readonly<{ password?: string; confirm?: string }>;

const said = (
  field: keyof NewPasswordErrors,
  key: MessageKey,
  t: Translate,
): NewPasswordErrors => ({
  [field]: t(key),
});

/** Its length as the API counts it. */
const lengthOf = (password: string): number => [...password.normalize("NFKC")].length;

/** What the page can say about a new password before it is sent; null when it may go. The API knows more: a leaked one. */
export function passwordErrors(
  password: string,
  confirm: string,
  t: Translate,
): NewPasswordErrors | null {
  if (lengthOf(password) < PASSWORD_LEAST) {
    return said("password", "staff.weak.tooShort", t);
  }
  return password === confirm ? null : said("confirm", "staff.passwordsDiffer", t);
}

/** What the API has against a new password, for its field; null for a refusal that is about something else. */
export const refusedPassword = (
  body: unknown,
  language: Language,
  t: Translate,
): NewPasswordErrors | null =>
  errorCodeOf(body) === "weak_password"
    ? { password: describeProblem(body, language, t).text }
    : null;
