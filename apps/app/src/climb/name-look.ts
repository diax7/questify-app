/** Room for a name, in points at the usual size of text. */
export type NameRoom = Readonly<{ width: number; height: number }>;
export type NameLook = Readonly<{
  size: number;
  line: number;
  lines: number;
  /** A line ends after a word or after "_". Otherwise it ends wherever it is full: only a very long name needs that. */
  parts: boolean;
  /** All of it is seen. */
  whole: boolean;
}>;

/** How wide the letters of the label font are, in shares of their size: read from the font itself, in classes of 0.02. */
const WIDTHS: readonly (readonly [RegExp, number])[] = [
  [/[ijlI.·'’\s]/, 0.26],
  [/[frt1]/, 0.41],
  [/[szFJL7]/, 0.54],
  [/[kvxZ2-]/, 0.57],
  [/[bdpqBKRXY4689]/, 0.65],
  [/[ADHNUV0_]/, 0.71],
  [/[wCGOQ]/, 0.78],
  [/[mM]/, 0.92],
  [/[W@]/, 1.03],
  [/[\u0590-\u08FF]/, 0.58],
];
const LETTER = 0.605;
const ALL = 1.02;

/** How wide a text is, in sizes of its letters. */
export const widthOf = (text: string): number =>
  ALL *
  Array.from(text).reduce(
    (sum, letter) => sum + (WIDTHS.find(([these]) => these.test(letter))?.[1] ?? LETTER),
    0,
  );

const piecesOf = (name: string, parts: boolean): readonly string[] =>
  name.match(parts ? /[^\s_-]*[\s_-]|[^\s_-]+/g : /\S*\s|\S+/g) ?? [];

/**
 * How many lines these pieces take that are `across` wide. A piece wider than a line begins in a line of its own and goes
 * on in the next, if it may, as every system writes it.
 */
function linesIn(pieces: readonly string[], across: number, goesOn: boolean): number {
  let [lines, used] = [1, 0];
  const add = (seen: string, all: string) => {
    if (used > 0 && used + widthOf(seen) > across) [lines, used] = [lines + 1, 0];
    used += widthOf(all);
  };
  for (const piece of pieces) {
    const word = piece.trimEnd();
    if (widthOf(word) <= across) add(word, piece);
    else if (!goesOn) return Number.POSITIVE_INFINITY;
    else {
      if (used > 0) [lines, used] = [lines + 1, 0];
      for (const letter of piece) add(letter, letter);
    }
  }
  return lines;
}

type Try = readonly [lines: number, size: number];

/** Lines and letters, the best first: one good line, then two, and small letters only for what does not fit otherwise. */
const TRIES: readonly Try[] = [
  ...[15, 14, 13].map((size) => [1, size] as const),
  ...[15, 14, 13, 12].map((size) => [2, size] as const),
  ...[13, 12, 11].map((size) => [3, size] as const),
  [1, 12],
  [2, 11],
  [1, 11],
];

const lineOf = (size: number): number => Math.round(size * (size < 12 ? 1.2 : 1.25));

/**
 * The room under the last of such narrow lines, which takes none of the page: the dots of a final "ي" hang below their
 * line, and a text that may not have more lines is cut where its box ends.
 */
export const UNDER_LINE = { paddingBottom: 3, marginBottom: -3 } as const;

const lookOf = ([lines, size]: Try, parts: boolean, whole: boolean): NameLook => ({
  size,
  line: lineOf(size),
  lines,
  parts,
  whole,
});

/**
 * How a name is written so that all of it is read: in letters as large as the room allows, over two lines, or three small
 * ones, before anything of it is cut. `largest` is the size of a name that fits easily.
 */
export function nameLook(name: string, { width, height }: NameRoom, largest = 15): NameLook {
  const fits = TRIES.filter(([lines, size]) => size <= largest && lines * lineOf(size) <= height);
  for (const parts of [true, false]) {
    const pieces = piecesOf(name, parts);
    const found = fits.find(([lines, size]) => linesIn(pieces, width / size, !parts) <= lines);
    if (found !== undefined) return lookOf(found, parts, true);
  }
  const holds = ([lines, size]: Try) => lines / size;
  const most = fits.reduce((best, one) => (holds(one) > holds(best) ? one : best), [1, 11] as Try);
  return lookOf(most, false, false);
}

/** How a text is written in one line, or null where its letters would get smaller than `least`. */
export function inOneLine(
  text: string,
  width: number,
  [largest, least]: readonly [number, number],
): NameLook | null {
  const look = nameLook(text, { width, height: lineOf(largest) }, largest);
  return look.whole && look.lines === 1 && look.size >= least ? look : null;
}

/** The name with the places where a line may end after "_", which no system does by itself. */
export const inParts = (name: string): string => name.replaceAll("_", "_\u200B");
