import { WIDE_FROM } from "#src/event/stage.ts";

export type Size = Readonly<{ width: number; height: number }>;

/**
 * Where in the painted lane its stalls end and the calm sand begins, as a share of its height. A phone sees only the middle
 * of the picture, where they end a little higher than at its sides.
 */
const SAND = { middle: 0.41, whole: 0.45 } as const;

/** How much of a phone's screen the entrance takes before the first card, and the least that still shows the gate. */
const SHARE = 0.232;
const LOWEST = 100;
/** How high the picture is where all of it can be seen. */
const WHOLE = 420;

/**
 * The painted lane over the first cards, which lie on its sand: how large the picture is, twice as wide as high, and where
 * the cards begin. On a short screen it is lower, so the prizes come sooner; what goes is sand, never the sky with its lamps.
 */
export function entranceOf({ width, height }: Size): Readonly<{ scene: Size; cards: number }> {
  const wide = width >= WIDE_FROM;
  const asked = Math.max(LOWEST, Math.round(height * SHARE));
  const high = Math.max(width / 2, wide ? WHOLE : asked / SAND.middle);
  return {
    scene: { width: high * 2, height: high },
    cards: Math.round(high * (wide ? SAND.whole : SAND.middle)),
  };
}

/** The cloth over the lane is a little less deep on a short screen. */
export const clothOf = ({ height }: Size): number => (height < 460 ? 32 : 40);
