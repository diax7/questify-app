/**
 * The painted board carries one pool of lamplight. It is laid so that the light falls under a prize the player can have
 * now, which makes it that prize's light; under a board without one it stays off the screen.
 */

/** Where the light is in the painted board, as a share of its width from the left. */
const LIGHT = 0.2;
/** Width over height of the painted board. */
const SHAPE = 10;
/** How much wider a piece is than a phone, so there is a place where its light cannot be seen. */
const DARK = 96;
/** The highest board, on a screen where several pieces lie beside each other. */
const HIGHEST = 52;

/** How high a board is in a lane of this width. */
export const boardOf = (width: number): number =>
  Math.min(HIGHEST, Math.round((width + DARK) / SHAPE));

/** What the light needs to know of a prize on the board: its place in the lane, from its start, and whether it shines. */
type Spot = Readonly<{ at: number; width: number; glows: boolean }>;

/**
 * How far from the start of the lane the first piece of a board lies, zero or less. `turn` counts the boards from the
 * top: of two prizes that shine every other board lights the other one, and one alone is lit a little to either side, so
 * the light never comes down in a line.
 */
export function pushOf(
  prizes: readonly Spot[],
  { turn, width, rtl }: Readonly<{ turn: number; width: number; rtl: boolean }>,
): number {
  const piece = boardOf(width) * SHAPE;
  const shining = prizes.filter((prize) => prize.glows);
  const lit = shining[turn % Math.max(1, shining.length)];
  const aside = shining.length === 1 ? (turn % 2 === 0 ? -0.14 : 0.14) : 0;
  const goal = lit === undefined ? width + (piece - width) / 2 : lit.at + lit.width * (0.5 + aside);
  // The picture itself is not mirrored, so counted from the right its light is on the other side.
  const push = (goal - (rtl ? 1 - LIGHT : LIGHT) * piece) % piece;
  return push > 0 ? push - piece : push;
}
