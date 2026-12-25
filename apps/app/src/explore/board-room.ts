/** What a poster has around its picture: its edges, the air and its days. */
const AROUND = 89;
/** The air between two posters, and what lies between two parts of the board: the title of the second one. */
export const GAP = 14;
const TITLE = 72;
/** The scan button stands this far over the window's lower edge, with a little air. */
const SCAN = 97;
/** The flattest arch that still shows a place. */
const LEAST = 116;

type Room = Readonly<{
  /** Where the first poster begins, and where the window ends. */
  first: number;
  end: number;
  /** How many events hang in each part of the board. */
  parts: readonly number[];
  /** As high as a picture gets. */
  most: number;
}>;

/**
 * How high the pictures on the board are: two events are seen whole over the scan button, their names and days too, where
 * the window has the room for it. Where it has not, the pictures stay large and the second one looks out under the first.
 */
export function pictureHeight({ first, end, parts, most }: Room): number {
  const [here = 0, next = 0] = parts;
  if (here + next < 2) return most;
  const between = here > 1 ? GAP : TITLE;
  const two = Math.floor((end - SCAN - first - between) / 2) - AROUND;
  return two < LEAST ? most : Math.min(two, most);
}
