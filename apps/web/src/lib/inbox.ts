import type { Language } from "@questify/shared";

/** The first characters of a request's text for its row: one line, cut at a space, with an ellipsis when cut. */
export function previewOf(text: string, max = 80): string {
  const line = text.replace(/\s+/gu, " ").trim();
  if (line.length <= max) {
    return line;
  }
  const cut = line.slice(0, max);
  const space = cut.lastIndexOf(" ");
  return `${(space > max / 2 ? cut.slice(0, space) : cut).trimEnd()}…`;
}

/** Somebody's own words among the facts of a row, in the quotation marks of the page's language. */
export const quoted = (text: string, language: Language): string =>
  text === "" ? "" : language === "ar" ? `«${text}»` : `“${text}”`;
