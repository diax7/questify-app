import type { RunningScene } from "#src/lib/big-screen.ts";

/**
 * What a big screen needs to run for a whole event day on its own: when its data is too old to look live, when it loads
 * itself again, and the small drift that keeps a bright header from burning into the panel (audit of the console and the
 * public pages, spec (g); ADR-855).
 */

/** Without a fresh answer for this long the screen says that it is catching up (ADR-855). */
export const STALE_MS = 12_000;
/** Without one for this long the old data goes and the whole screen says that there is no connection. */
export const LOST_MS = 5 * 60_000;

/** How old what is on the screen is: fresh, old enough to say so, or too old to show. */
export type Freshness = "live" | "stale" | "lost";

/** The freshness of data that arrived `age` milliseconds ago. */
export const freshnessOf = (age: number): Freshness =>
  age >= LOST_MS ? "lost" : age >= STALE_MS ? "stale" : "live";

/** How long until data of this age reads differently, or null when it cannot get any older than it reads. */
export const changesInMs = (age: number): number | null =>
  age >= LOST_MS ? null : (age >= STALE_MS ? LOST_MS : STALE_MS) - age;

/** A screen loads itself again after this long, so a long day leaves nothing behind and a new version arrives. */
export const RELOAD_MS = 6 * 60 * 60_000;
/** It does so only right after a good answer: a page that cannot be loaded again would leave the hall an error. */
const RELOAD_FRESH_MS = 10_000;

const TIMED: readonly RunningScene[] = ["finale", "cheers"];

/** Whether the screen may load itself again at this change of scene: never into, out of or during a timed scene. */
export function mayReload(
  now: Readonly<{ upMs: number; ageMs: number; from: RunningScene | undefined; to: RunningScene }>,
): boolean {
  const timed = TIMED.includes(now.to) || (now.from !== undefined && TIMED.includes(now.from));
  return !timed && now.upMs >= RELOAD_MS && now.ageMs <= RELOAD_FRESH_MS;
}

/** The picture walks one small circle in this many turns of 15 seconds: 8 minutes. */
const DRIFT_TURNS = 32;
/** The circle's radius in the screen's own unit, so its whole width is half a unit. */
const DRIFT_RADIUS = 0.25;

const onCircle = (part: number): number => Math.round(part * DRIFT_RADIUS * 1000) / 1000;

/** Where the picture stands on its circle at a turn, in the screen's unit. It moves with a scene, so nobody sees it. */
export function driftOf(turn: number): Readonly<{ x: number; y: number }> {
  const angle = ((turn % DRIFT_TURNS) / DRIFT_TURNS) * 2 * Math.PI;
  return { x: onCircle(Math.cos(angle)), y: onCircle(Math.sin(angle)) };
}
