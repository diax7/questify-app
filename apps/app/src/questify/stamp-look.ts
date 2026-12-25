import { EXPEDITION as c } from "@questify/shared";

/** The three inks of a stamp pad. */
export const INKS = [c.pine, c.leather, c.error] as const;
/** The furthest a stamp stands askew, in degrees: pressed by hand, still easy to read. */
export const ASKEW = 7;

export type StampLook = Readonly<{ ink: string; turn: number }>;

/** Any text as a number that is always the same for it. */
function seedOf(text: string): number {
  let seed = 7;
  for (const letter of text) seed = (seed * 31 + (letter.codePointAt(0) ?? 0)) % 9973;
  return seed;
}

/** How a stamp was pressed: its ink and how far it stands askew. The same event looks the same every time. */
export function stampLook(key: string): StampLook {
  const seed = seedOf(key);
  return {
    ink: INKS[seed % INKS.length] ?? c.pine,
    turn: (Math.floor(seed / INKS.length) % (ASKEW * 2 + 1)) - ASKEW,
  };
}

/** The least a page of the book holds, so that an empty one already looks like a page of it. */
export const LEAST_PLACES = 4;

/**
 * How many empty places stand after the stamps: the row is finished, and there is always at least one that waits for the next
 * event. None while older stamps are still to come: the page does not end there.
 */
export function emptyPlaces(stamps: number, columns: number, ends: boolean): number {
  if (!ends) return 0;
  const least = Math.max(LEAST_PLACES, stamps + 1);
  return Math.ceil(least / columns) * columns - stamps;
}
