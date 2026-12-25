/**
 * A text as people type it when they look for it: no case, no accents, no Arabic vowel marks or stretched letters, every
 * form of alef and hamza as the plain letter, «ى» as «ي» and «ة» as «ه».
 */
export const plainText = (text: string): string =>
  text
    .normalize("NFKD")
    .replace(/[\p{M}\u0640]/gu, "")
    .replaceAll("ى", "ي")
    .replaceAll("ة", "ه")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();

/** The words someone looks for, plain. A typed «الـ» is left off, so «المهمة» also finds a title that says «مهمة». */
export const wordsTyped = (query: string): readonly string[] =>
  plainText(query)
    .split(" ")
    .filter(Boolean)
    .map((word) => word.replace(/^ال(?=.{3})/u, ""));

/** Whether any of `texts` holds every word of the query, in any order; an empty query finds everything. */
export function findsText(query: string, texts: readonly (string | null | undefined)[]): boolean {
  const all = texts.map((text) => plainText(text ?? "")).join("\n");
  return wordsTyped(query).every((word) => all.includes(word));
}
