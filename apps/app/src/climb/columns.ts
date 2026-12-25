import { formatNumber, type Language } from "@questify/shared";
import { widthOf } from "#src/climb/name-look.ts";
import type { ShownRow } from "#src/event/ranking.ts";

/** The size of a score. */
export const SCORE_SIZE = 15;

/** How wide the scores are, at the usual size of text: as the widest of them, so that all of them end in one line. */
export const scoreColumn = (rows: readonly ShownRow[], language: Language): number =>
  Math.max(
    0,
    // Every digit counts as a 0, the widest: this font has none of one width.
    ...rows.map(({ score }) =>
      score === null
        ? 0
        : Math.ceil(widthOf(formatNumber(score, language).replaceAll(/\d/g, "0")) * SCORE_SIZE),
    ),
  );

/** A place is written this large; from a thousand on it is smaller, so that it leaves room for the name. */
const PLACE_SIZE = 20;
const LONG_PLACE_SIZE = 15;
/** At that size, in points: the widest digit of the heading font, and what stands between thousands. */
const DIGIT = 13;
const BETWEEN = 5;

export const placeSize = (place: string): number =>
  place.length > 3 ? LONG_PLACE_SIZE : PLACE_SIZE;

/** How wide a place is, as it is written. */
export function placeWidth(place: string): number {
  const digits = place.replaceAll(/\D/g, "").length;
  const wide = digits * DIGIT + (place.length - digits) * BETWEEN;
  return Math.ceil((wide * placeSize(place)) / PLACE_SIZE);
}

/** How wide the places are, at the usual size of text: as the widest of them, so that all the faces stand in one line. */
export const placeColumn = (places: readonly number[], language: Language): number =>
  Math.max(0, ...places.map((place) => placeWidth(formatNumber(place, language))));

/** A medal and two digits fit into this. */
export const MARK = 34;
/** A place grows with the phone's text size up to here. */
export const PLACE_MOST = 1.2;

/** The room a place takes at the start of its row: no number is cut in it, and none needs less than a medal. */
export const markWidth = (column: number, scale: number): number =>
  Math.max(MARK, Math.ceil(column * Math.min(PLACE_MOST, scale)));
