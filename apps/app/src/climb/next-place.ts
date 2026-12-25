import { nameLook, widthOf, type NameRoom } from "#src/climb/name-look.ts";
import type { ShownRow } from "#src/event/ranking.ts";

/** What is still missing to stand before the next player: so many points bring this place. */
export type NextPlace = Readonly<{ place: number; points: number }>;

/**
 * The place before the player's own and the points to it: one more than the player there has, because whoever reached a
 * score first stands before (FR-606). `ahead` is the score of that player where the list does not show them; without it
 * nothing is said. Null too for the first, and where the event shows places only.
 */
export function nextPlace(
  rows: readonly Pick<ShownRow, "rank" | "score" | "isMe">[],
  ahead: number | null,
): NextPlace | null {
  const own = rows.find((row) => row.isMe);
  if (own === undefined || own.score === null || own.rank <= 1) return null;
  const place = own.rank - 1;
  const score = rows.find((row) => row.rank === place)?.score ?? ahead;
  // A list that was read in the middle of a change may show the one before with less.
  return score === null || score < own.score ? null : { place, points: score - own.score + 1 };
}

/** How the words of it are written under the player's own name: in letters of this size, with the sign of the points or not. */
export type NextLook = Readonly<{ size: number; line: number; coin: boolean }>;

const USUAL = 13;
/** No digit is drawn smaller than this (QD-11). */
const LEAST = 12;
/** The sign of the points and the gap after it, in sizes of the letters. */
export const COIN = 1.1;
export const COIN_GAP = 0.25;

/**
 * As large as the row is wide, and never cut: in a narrow one the sign goes first, and where a digit would get too small,
 * or the player's own name would lose a part, nothing stands there. The room is in points at the usual size of text, which
 * is drawn `scale` times as large.
 */
export function nextLook(
  words: string,
  name: string,
  { width, height }: NameRoom,
  scale: number,
): NextLook | null {
  for (const coin of [true, false]) {
    const size = Math.min(USUAL, width / (widthOf(words) + (coin ? COIN + COIN_GAP : 0)));
    const line = Math.round(size * 1.25);
    const whole = nameLook(name, { width, height: height - line }).whole;
    if (size * scale >= LEAST && whole) return { size, line, coin };
  }
  return null;
}
