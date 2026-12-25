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

/** A stretch of a text: where it starts, and the first place after it. */
export type Span = readonly [from: number, to: number];

/** The plain letters of a text, and where in it each of them stands; a last entry is the text's end. */
function lettersOf(text: string): Readonly<{ plain: string; at: readonly number[] }> {
  const at: number[] = [];
  let plain = "";
  let place = 0;
  for (const letter of text) {
    const bare = /\s/u.test(letter) ? " " : plainText(letter);
    at.push(...Array<number>(bare.length).fill(place));
    plain += bare;
    place += letter.length;
  }
  return { plain, at: [...at, text.length] };
}

/** Every place of one word. A mark over its last letter goes with it. */
function placesOf(word: string, { plain, at }: ReturnType<typeof lettersOf>): readonly Span[] {
  const spans: Span[] = [];
  for (let from = plain.indexOf(word); from !== -1; from = plain.indexOf(word, from + 1)) {
    spans.push([at[from] ?? 0, at[from + word.length] ?? 0]);
  }
  return spans;
}

/** Where the words of a search (`wordsTyped`) stand in a text. Words with only a space between them are one stretch. */
export function foundIn(text: string, words: readonly string[]): readonly Span[] {
  const letters = lettersOf(text);
  const joined: Span[] = [];
  const spans = words
    .filter((word) => word !== "")
    .flatMap((word) => placesOf(word, letters))
    .toSorted(([one], [other]) => one - other);
  for (const [from, to] of spans) {
    const last = joined.at(-1);
    if (last !== undefined && text.slice(last[1], from).trim() === "") {
      joined[joined.length - 1] = [last[0], Math.max(last[1], to)];
    } else {
      joined.push([from, to]);
    }
  }
  return joined;
}

/** Whether any of `texts` holds every word of the query, in any order; an empty query finds everything. */
export function findsText(query: string, texts: readonly (string | null | undefined)[]): boolean {
  const all = texts.map((text) => plainText(text ?? "")).join("\n");
  return wordsTyped(query).every((word) => all.includes(word));
}
