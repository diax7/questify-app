/** How far a slide stands from the one in view, for every place the row can be in; a slide jumps to the other side unseen. */
export type SlideRange = Readonly<{
  inputRange: readonly number[];
  outputRange: readonly number[];
}>;

const JUMP = 0.0001;

/**
 * Where slide `index` of `count` stands while the row moves on: 0 is in view, 1 the next one, -1 the one before. The row
 * goes round, so after the last slide the first one follows. `inputRange` is the place of the row within one round.
 */
export function slideRange(index: number, count: number): SlideRange {
  const half = count / 2;
  const turns = (index + half) % count;
  return {
    inputRange: [0, turns, turns + JUMP, count],
    outputRange: [turns - half, -half, half - JUMP, turns - half],
  };
}

/** The slide in view at a place that counts on without end. */
export const slideAt = (place: number, count: number): number => ((place % count) + count) % count;

/** The shortest way from a place to a slide: a tap on a dot never runs the long way round. */
export function placeOf(slide: number, from: number, count: number): number {
  const ahead = slideAt(slide - from, count);
  return from + (ahead > count / 2 ? ahead - count : ahead);
}
