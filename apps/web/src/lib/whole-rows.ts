/** A list and the room it has, all of it in pixels. */
export type Room = Readonly<{
  /** How high each row is, the first one first. */
  rows: readonly number[];
  /** What the list and the button under it can take. */
  free: number;
  /** The button that shows the others, once there are any. */
  more: number;
}>;

/** How many rows show whole: all of them where they fit, else as many as leave room for the button; never none. */
export function wholeRows({ rows, free, more }: Room): number {
  if (heightOf(rows) <= free) {
    return rows.length;
  }
  const beyond = rows.findIndex((_, at) => heightOf(rows.slice(0, at + 1)) + more > free);
  return Math.max(1, beyond);
}

export const heightOf = (rows: readonly number[]): number =>
  rows.reduce((height, row) => height + row, 0);

/** The first few rows of a list that is as long as it likes; a button in the place of a single row would hide it for nothing. */
export const fewRows = (count: number, few: number): number => (count <= few + 1 ? count : few);
