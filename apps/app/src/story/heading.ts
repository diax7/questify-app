/** So much larger the words over a drawn sky may get where the phone asks for it: every part of it has its place. */
export const MOST = 1.2;

/** The letters of a heading: smaller in a narrow window. */
const SIZE = { usual: 38, narrow: 34, from: 360 } as const;
const LINE = 1.36;
/** How wide one of them is on average, in heights of the letters, and the air at both sides of a page. */
const LETTER = 0.47;
const SIDES = 48;

/** A heading over the night in a window of this width: always one line of the same height, whatever it says. */
export function headingIn(
  width: number,
  text: string,
  scale: number,
): Readonly<{ fontSize: number; lineHeight: number }> {
  const usual = width < SIZE.from ? SIZE.narrow : SIZE.usual;
  const fits = (width - SIDES) / (Array.from(text).length * LETTER * scale);
  return { fontSize: Math.min(usual, Math.floor(fits)), lineHeight: Math.round(usual * LINE) };
}
