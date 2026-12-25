import { formatNumber, type Language } from "./digits";

const PLACEHOLDER = /\{([a-zA-Z][a-zA-Z0-9]*)\}/g;

/**
 * A number with its percent sign, or a username with its "@". In an Arabic line the sign would jump to the other side
 * ("%88", "noura@"); a mark that nobody sees, before the two, keeps them one piece that reads from the left, as the marks
 * before "+{points}" do.
 */
const SIGNED = /@\{[a-zA-Z][a-zA-Z0-9]*\}|\{[a-zA-Z][a-zA-Z0-9]*\}%/g;
const FROM_THE_LEFT = "\u200e";

const withSigns = (template: string, language: Language): string =>
  language === "ar" ? template.replace(SIGNED, `${FROM_THE_LEFT}$&`) : template;

/** The names inside {braces} in a text, each once, sorted. */
export function placeholdersOf(text: string): string[] {
  return [...new Set([...text.matchAll(PLACEHOLDER)].map((match) => match[1] ?? ""))].sort();
}

/**
 * Fills the placeholders of a text. Numbers are shown in Western digits (FR-1507). A placeholder with no value
 * stays as it is, so a missing value is visible instead of silently blank. Values are not filled in again.
 */
export function interpolate(
  template: string,
  params: Readonly<Record<string, string | number>>,
  language: Language,
): string {
  return withSigns(template, language).replace(PLACEHOLDER, (whole, name: string) => {
    const value = params[name];
    if (value === undefined) {
      return whole;
    }
    return typeof value === "number" ? formatNumber(value, language) : value;
  });
}
