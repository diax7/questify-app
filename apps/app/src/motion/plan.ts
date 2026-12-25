/** The arithmetic behind the moving parts, kept free of React Native so it can be tested. */

/** Items after this one arrive together: a long list must not keep a person waiting. */
const STAGGERED = 7;

/** How long the item at `index` waits before it arrives. Between two places it waits between their times. */
export function enterDelay(index: number, step: number): number {
  return Math.min(Math.max(0, index), STAGGERED) * step;
}

/** Where the item at `index` has its turn when a list of `count` arrives one by one to its end, in the time a short one takes. */
export const evenly = (index: number, count: number): number =>
  index * Math.min(1, STAGGERED / Math.max(1, count - 1));

/** A repeatable value in 0..1 for the nth piece of an effect, so the same win always looks the same. */
export function scatter(index: number, salt: number): number {
  const wave = Math.sin((index + 1) * 12.9898 + (salt + 1) * 78.233) * 43758.5453;
  return wave - Math.floor(wave);
}

/** A piece of falling paper: where it begins, when, and to which side it swings. */
type Paper = Readonly<{ side: number; delay: number; sway: number }>;
/** How wide the strip at each side is in which paper falls past what stands in the middle, as a share of the width. */
const STRIP = 0.11;

/**
 * How a piece of paper gets down, across the width: where it begins, and how far it has drifted at three moments of its
 * fall, all as shares of the width. With `past`, the share of the way down at which something in the middle ends, it stays
 * in the strip of its side until then, and only drifts in under it.
 */
export function paperWay({ side, delay, sway }: Paper, past: number | null) {
  if (past === null)
    return { side, at: [delay, (1 + delay) / 2, 1], drift: [0, sway * 0.23, sway * -0.09] };
  const first = side < 0.5;
  const along = (first ? side : side - 0.5) * 2 * STRIP;
  const under = delay + Math.min(0.96, past + 0.03) * (1 - delay);
  const inwards = (first ? 1 : -1) * (0.12 + Math.abs(sway) * 0.5);
  return {
    side: first ? along : 1 - STRIP - 0.03 + along,
    at: [delay, under, 1],
    drift: [0, sway * 0.02, inwards],
  };
}

export type Point = Readonly<{ x: number; y: number }>;

/** The middle of a coin comes no closer to the upper edge, so it stays whole also over a place at the very top. */
const CEILING = 16;

/**
 * The stops of a thrown coin between two points: it rises above both, as far as the picture goes, then drops into the
 * target. `bend` spreads a handful of coins sideways so they do not fly as one.
 */
export function throwPath(from: Point, to: Point, bend: number) {
  const top = Math.max(CEILING, Math.min(from.y, to.y) - 34 - Math.abs(bend) * 26);
  const middle = (from.x + to.x) / 2 + bend * 46;
  return {
    inputRange: [0, 0.45, 1],
    x: [from.x, middle, to.x],
    y: [from.y, top, to.y],
  };
}

/** Coins for a number of points: enough to feel it, few enough to stay smooth. */
export function coinsFor(points: number): number {
  if (points <= 0) {
    return 0;
  }
  return Math.min(9, Math.max(3, Math.round(Math.log2(points + 1))));
}

/** How far a row starts from its new place after the order changed; nothing for a row that is new or did not move. */
export function rowOffset(before: number | undefined, now: number, height: number): number {
  return before === undefined ? 0 : (before - now) * height;
}
