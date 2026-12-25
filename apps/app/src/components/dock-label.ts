/** The bottom bar's own measures: how wide it gets, the air at its sides, and the place of Scan in its middle. */
export const BAR = { widest: 820, side: 6, scan: "20%", scanWidest: 96 } as const;

/** The size of a name in the bar, how far a phone's setting may enlarge it, and what keeps two names apart. */
export const LABEL = 12;
const MOST = 1.3;
const APART = 3;

/** How wide the place of one destination is, with this many of them on the fuller side of Scan. */
export function placeIn(width: number, beside: number): number {
  const row = Math.min(width, BAR.widest) - BAR.side * 2;
  const scan = Math.min(BAR.scanWidest, (row * Number.parseFloat(BAR.scan)) / 100);
  return (row - scan) / 2 / Math.max(1, beside);
}

const USUAL = 0.62;
/** How wide the other letters of the label font are, as shares of its size, taken from the font; the first that knows one tells. */
const WIDTHS: readonly (readonly [RegExp, number])[] = [
  [/[سشصض]/, 1],
  [/[جحخطظ]/, 0.72],
  [/[اأإآل]/, 0.32],
  [/[بتثنيىئ]/, 0.42],
  [/[دذرزوؤ]/, 0.46],
  [/[\u0600-\u06FF]/, 0.56],
  [/[ijlI']/, 0.28],
  [/[frt1]/, 0.43],
  [/[mMW]/, 0.96],
  [/[wOQG&]/, 0.81],
  [/[A-Z]/, 0.71],
];
/** These end an Arabic word with a long stroke. */
const ENDS = /[بتثفنكقسشصضيىل]$/;
const STROKE = 0.47;

/** How wide a word is, in sizes of its letters. */
export const widthOf = (word: string): number =>
  [...word].reduce(
    (sum, letter) => sum + (WIDTHS.find(([letters]) => letters.test(letter))?.[1] ?? USUAL),
    ENDS.test(word) ? STROKE : 0,
  );

/**
 * How many times their size the names in the bar may take: all of them the same, so they stay one size, and as much as the
 * longest word leaves room for in its place. A name of two words has a line for each.
 */
export function labelRoom(names: readonly string[], place: number): number {
  const widest = Math.max(...names.flatMap((name) => name.split(/\s+/)).map(widthOf));
  return Math.min(MOST, Math.max(1, (place - APART) / (LABEL * widest)));
}
