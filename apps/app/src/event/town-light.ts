import type { Moment } from "#src/event/moment.ts";

/**
 * Where a lantern hangs in a picture of the town, as shares of its width and height, how far its light reaches, and the
 * step of the trail that lights it.
 */
export type Lantern = Readonly<{ x: number; y: number; reach: number; step: number }>;

/** The steps of the trail; the last one lights the gate. */
export const STEPS = 7;

/** The lanterns of the tall picture (phones), from the road to the gate. */
export const ROAD: readonly Lantern[] = [
  { x: 0.879, y: 0.551, reach: 0.36, step: 1 },
  { x: 0.192, y: 0.848, reach: 0.42, step: 1 },
  { x: 0.122, y: 0.488, reach: 0.34, step: 2 },
  { x: 0.842, y: 0.298, reach: 0.26, step: 3 },
  { x: 0.219, y: 0.3125, reach: 0.26, step: 4 },
  { x: 0.714, y: 0.2047, reach: 0.18, step: 5 },
  { x: 0.3125, y: 0.203, reach: 0.18, step: 6 },
  { x: 0.508, y: 0.164, reach: 0.34, step: STEPS },
];

/** The lanterns of the wide picture (large screens), in the same order. */
export const SQUARE: readonly Lantern[] = [
  { x: 0.301, y: 0.816, reach: 0.15, step: 1 },
  { x: 0.799, y: 0.84, reach: 0.15, step: 2 },
  { x: 0.369, y: 0.7, reach: 0.1, step: 3 },
  { x: 0.705, y: 0.765, reach: 0.12, step: 4 },
  { x: 0.404, y: 0.678, reach: 0.07, step: 5 },
  { x: 0.636, y: 0.711, reach: 0.09, step: 6 },
  { x: 0.523, y: 0.635, reach: 0.16, step: STEPS },
];

export type Light = Readonly<{
  /** How many steps of the trail have light. */
  lit: number;
  /** From full day (0) to full night (1). */
  night: number;
}>;

export const DAY: Light = { lit: 0, night: 0 };

/**
 * The town as a player's finished quests light it (ADR-844). The first quest always lights a lantern, the gate waits for
 * the last one, and night falls at half way. The numbers are the server's: while the event runs, the picture never promises more.
 */
export function townLight(done: number, total: number): Light {
  if (total <= 0 || done <= 0) return DAY;
  if (done >= total) return { lit: STEPS, night: 1 };
  const share = done / total;
  const lit = Math.min(STEPS - 1, Math.max(1, Math.floor(share * STEPS)));
  // Words stand on the road, so it is never half dark: either dusk, where dark words read well, or night.
  return { lit, night: share < 0.5 ? 0.2 + share * 0.5 : 0.8 + (share - 0.5) * 0.3 };
}

/**
 * The town at this moment of the event: asleep until its gate opens, as lit as this player made it while it runs, and full
 * of light for everyone once it is over.
 */
export function lightAt(moment: Moment, done: number, total: number): Light {
  if (moment === "before") return { lit: 0, night: 1 };
  if (moment === "over") return { lit: STEPS, night: 1 };
  return townLight(done, total);
}

/** Whether words on the town need to be light. */
export const isDark = (light: Light): boolean => light.night > 0.5;
