import type { Spot } from "#src/story/finish-view.ts";
import { spotsAlong, type Hung } from "#src/story/sky.ts";

/** The moments of a lantern's way that are worked out before; it goes straight on between two of them. */
export const WAY = [0, 0.15, 0.3, 0.45, 0.6, 0.75, 0.9, 1] as const;

/** Quick out of the gate, and slower and slower the higher it is. */
const risen = (t: number): number => 1 - (1 - t) ** 3;
/** It drifts to its side once it is over the roofs. */
const aside = (t: number): number => t * t * (3 - 2 * t);
/** It is small down there. */
const FAR = 0.3;

export type WayUp = Readonly<{
  /** The moments the others are for. */
  at: readonly number[];
  /** How far it still is from its place, in units. */
  x: readonly number[];
  y: readonly number[];
  scale: readonly number[];
  /** It comes out of the light of the gate. */
  seen: readonly number[];
}>;

/** A lantern's way from the gate to its place in the sky, at each of the moments. */
export const wayUp = (from: Spot, to: Spot): WayUp => ({
  at: WAY,
  x: WAY.map((t) => (from.x - to.x) * (1 - aside(t))),
  y: WAY.map((t) => (from.y - to.y) * (1 - risen(t))),
  scale: WAY.map((t) => FAR + (1 - FAR) * risen(t)),
  seen: WAY.map((t) => Math.min(1, t / 0.15)),
});

/** The moments of a way that winds: more of them, so its bends stay round. */
const WINDS = Array.from({ length: 21 }, (_, index) => index / 20);
/** It sets out and arrives gently, and has most of its way behind it in between. */
const travelled = (t: number): number => (t < 0.5 ? 2 * t * t : 1 - 2 * (1 - t) ** 2);

/**
 * The way of a lantern that goes along a line to its place `share` of the length up: `small` is its size at the gate, for
 * its size there.
 */
export function wayAlong(line: readonly Spot[], share: number, small: number): WayUp {
  const spots = spotsAlong(
    line,
    WINDS.map((t) => travelled(t) * share),
  );
  const ends = spots.at(-1) ?? { x: 0, y: 0 };
  return {
    at: WINDS,
    x: spots.map(({ x }) => x - ends.x),
    y: spots.map(({ y }) => y - ends.y),
    scale: WINDS.map((t) => small + (1 - small) * travelled(t)),
    seen: WINDS.map((t) => Math.min(1, t / 0.15)),
  };
}

/** The way of a lantern that hangs in the sky already to another place in it, where it may be larger or smaller. */
export function wayOver(from: Hung, to: Hung): WayUp {
  const small = from.size / to.size;
  return {
    at: WINDS,
    x: WINDS.map((t) => (from.x - to.x) * (1 - travelled(t))),
    y: WINDS.map((t) => (from.y - to.y) * (1 - travelled(t))),
    scale: WINDS.map((t) => small + (1 - small) * travelled(t)),
    seen: WINDS.map(() => 1),
  };
}
