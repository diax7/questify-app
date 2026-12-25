import type { Stage } from "#src/event/stage.ts";

/** How far the phone's text size may enlarge the event's name; it stands in a drawn scene. */
export const NAME_ROOM = 1.25;

type Step = Readonly<{ size: number; lines: number }>;

/** From the largest type to the smallest, with how many lines of it look well. The last one is taken when none fits. */
const STEPS: Readonly<Record<Stage["shape"], readonly [Step, ...Step[]]>> = {
  tall: [
    { size: 31, lines: 1 },
    { size: 26, lines: 2 },
    { size: 22, lines: 3 },
    { size: 19, lines: 3 },
    { size: 17, lines: 3 },
    { size: 16, lines: 3 },
    { size: 15, lines: 3 },
    { size: 14, lines: 3 },
    { size: 13, lines: 3 },
  ],
  wide: [
    { size: 35, lines: 1 },
    { size: 30, lines: 1 },
    { size: 25, lines: 2 },
    { size: 21, lines: 2 },
  ],
};

/** The most lines a name gets: one more than planned, for words that turn out wider than was thought. */
export const NAME_LINES = { tall: 4, wide: 3 } as const satisfies Record<Stage["shape"], number>;

const SPACE = 0.19;
const USUAL = 0.58;
/** How wide the other letters of the heading are, as shares of its size, taken from the font; the first that knows one tells. */
const WIDTHS: readonly (readonly [RegExp, number])[] = [
  [/[سشصض]/, 0.78],
  [/[جحخطظ]/, 0.7],
  [/[اأإآل]/, 0.29],
  [/[بتثنيىئ]/, 0.34],
  [/[\u0600-\u06FF]/, 0.47],
  [/[ijl.,:'’!]/, 0.29],
  [/[Ift()-]/, 0.37],
  [/[crsz]/, 0.47],
  [/[aevxy]/, 0.52],
  [/[HKDOQw&]/, 0.79],
  [/[MWm]/, 0.93],
  [/[A-Z]/, 0.7],
];
/** These end an Arabic word with a long stroke. */
const ENDS = /[بتثفنكسشصضيىل]$/;
const STROKE = 0.44;

const widthOf = (word: string): number =>
  [...word].reduce(
    (sum, letter) => sum + (WIDTHS.find(([letters]) => letters.test(letter))?.[1] ?? USUAL),
    ENDS.test(word) ? STROKE : 0,
  );

/** How many lines a name takes, word by word, in `room` times the size of its type. A word never breaks. */
export function linesOf(name: string, room: number): number {
  let lines = 1;
  let used = -SPACE;
  for (const word of name.trim().split(/\s+/)) {
    const width = widthOf(word);
    if (width > room) return Number.POSITIVE_INFINITY;
    used += SPACE + width;
    if (used <= room) continue;
    lines += 1;
    used = width;
  }
  return lines;
}

/**
 * The type of the event's name, so it stays on its road whatever an organizer calls the event: large for a short name, two
 * lines for a usual one, three smaller ones for a long one. `scale` is the phone's text size.
 */
export function nameType(name: string, stage: Stage, scale: number) {
  const steps = STEPS[stage.shape];
  const larger = Math.min(NAME_ROOM, Math.max(1, scale));
  const step =
    steps.find(({ size, lines }) => linesOf(name, stage.road / (size * larger)) <= lines) ??
    steps[steps.length - 1] ??
    steps[0];
  return {
    fontSize: step.size,
    lineHeight: Math.round(step.size * 1.4),
    // Large letters stand a little closer; small ones need their air.
    letterSpacing: step.size > 25 ? -0.3 : 0,
  };
}
