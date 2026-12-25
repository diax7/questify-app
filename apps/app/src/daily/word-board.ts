import { WORD_LENGTH } from "@questify/shared";
import { MAX_ATTEMPTS } from "#src/daily/daily-state.ts";
import { PAGE } from "#src/event/stage.ts";

/** What the game may fill: the page under its header, as wide as the window. */
export type Room = Readonly<{ width: number; height: number }>;

/** One key with its share of the air around it, so no finger falls between two keys (PG-21). */
const KEY = { least: 49, most: 60, widest: 48 } as const;
const CELL = { least: 30, most: 62 } as const;
/** Two thumbs reach no further than this on a tablet. */
const WIDEST = 480;
/** The air under the last row of keys. */
const EDGE = 8;
/** Below this height every point goes to the letters. */
const TIGHT = 560;

export type WordBoard = Readonly<{
  /** The side of a letter's cell, the air between two of them, and the wood around all. */
  cell: number;
  gap: number;
  rim: number;
  /** The air between the board and the keys. */
  between: number;
  key: Readonly<{ width: number; height: number }>;
  /** Enter and Delete: they fill the two ends of the last row of letters. */
  end: number;
}>;

const within = (value: number, least: number, most: number) =>
  Math.floor(Math.min(most, Math.max(least, value)));

/** How high the whole board stands. */
export const boardHeight = ({ cell, gap, rim }: WordBoard): number =>
  cell * MAX_ATTEMPTS + gap * (MAX_ATTEMPTS - 1) + rim * 2;

/** How high the keys stand, with the air under them. */
export const keysHeight = ({ key }: WordBoard, rows: number): number => key.height * rows + EDGE;

/**
 * Lays the board and its keys out so that all of it is seen at once, on the smallest phone too (PG-21): the keys never
 * get smaller than a thumb needs, the letters take what is left, and what they do not need makes the keys higher.
 */
export function boardFor(
  { width, height }: Room,
  keys: ReadonlyArray<readonly string[]>,
): WordBoard {
  const tight = height < TIGHT;
  const gap = tight ? 4 : 6;
  const rim = tight ? 6 : 10;
  const between = tight ? 12 : 22;
  const across = Math.min(width, WIDEST);
  const air = rim * 2 + gap * (MAX_ATTEMPTS - 1);
  const left = height - EDGE - between - air - KEY.least * keys.length;
  const wide = (across - PAGE * 2 - rim * 2 - gap * (WORD_LENGTH - 1)) / WORD_LENGTH;
  const cell = within(Math.min(left / MAX_ATTEMPTS, wide), CELL.least, CELL.most);
  const spare = left - cell * MAX_ATTEMPTS;
  const most = Math.max(...keys.map((row) => row.length));
  const last = keys[keys.length - 1]?.length ?? most;
  const key = {
    width: within((across - 8) / most, 0, KEY.widest),
    height: within(KEY.least + spare / (keys.length * 2), KEY.least, KEY.most),
  };
  return { cell, gap, rim, between, key, end: (key.width * (most - last)) / 2 };
}
