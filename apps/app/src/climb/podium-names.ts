import { inOneLine } from "#src/climb/name-look.ts";
import { rowNames, type ShownRow } from "#src/event/ranking.ts";

/** The letters of a name on a block, the smallest it has in one line, and those of the username under it. */
export const NAME = 14;
const NAME_LEAST = 13;
export const HANDLE = { size: 12, line: 14 } as const;

/** How the first three are named, all three in the same way: over how many lines, and whether one is the username's. */
export type PodiumNames = Readonly<{ lines: 1 | 2; handles: boolean }>;

/**
 * Where the event shows both names, each has a line of its own (FR-1842). But a name that itself needs two lines, or a
 * username too long for its line, leaves all three with their names alone; a player's own page has both. `width` is that
 * of the words on a block, at the usual size of text.
 */
export function podiumNames(top: readonly ShownRow[], width: number): PodiumNames {
  const names = top.flatMap((row) => rowNames(row) ?? []);
  if (names.some(({ first }) => inOneLine(first, width, [NAME, NAME_LEAST]) === null))
    return { lines: 2, handles: false };
  const seconds = names.flatMap(({ second }) => second ?? []);
  const { size } = HANDLE;
  const handles =
    seconds.length > 0 && seconds.every((name) => inOneLine(name, width, [size, size]) !== null);
  return { lines: handles ? 2 : 1, handles };
}
