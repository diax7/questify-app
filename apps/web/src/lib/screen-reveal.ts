import type { FinaleView } from "#src/lib/big-screen.ts";

/**
 * The finale's reveal (FR-254, ADR-855): the winners arrive from the last place to the second, the hall holds its breath,
 * and the first has the whole screen to itself before the full list comes back.
 */
export const REVEAL_MS = {
  /** Between two of the places from the last up to the fourth. */
  place: 1200,
  /** After the third, and after the second. */
  podium: 1600,
  /** The quiet before the first. */
  hush: 2000,
  /** The first alone on the screen. */
  first: 4400,
} as const;

/** Out of touch for this long, a screen shows the winners at once. One read that hung is no reason to skip the reveal. */
export const REVEAL_LATE_MS = 60_000;

/** What of the winners shows: how many, counted from the last place up, and whether the first is alone on the screen. */
export type RevealView = Readonly<{
  shown: number;
  alone: boolean;
  /** Milliseconds until it shows more, or null once everything is up. */
  nextIn: number | null;
}>;

/** When each winner arrives after the reveal starts, in the order of their places (the first arrives last). */
export function revealTimes(count: number): readonly number[] {
  const times: number[] = [];
  let at = 0;
  for (let index = count - 1; index > 0; index -= 1) {
    times[index] = at;
    at += index > 2 ? REVEAL_MS.place : REVEAL_MS.podium;
  }
  if (count > 0) {
    times[0] = at + REVEAL_MS.hush;
  }
  return times;
}

/** What shows `elapsed` milliseconds into the reveal of `count` winners. */
export function revealViewOf(count: number, elapsed: number): RevealView {
  const times = revealTimes(count);
  const first = times[0];
  if (first === undefined) {
    return { shown: 0, alone: false, nextIn: null };
  }
  const shown = times.filter((at) => at <= elapsed).length;
  const alone = elapsed >= first && elapsed < first + REVEAL_MS.first;
  const next = alone ? first + REVEAL_MS.first : times.findLast((at) => at > elapsed);
  return { shown, alone, nextIn: next === undefined ? null : next - elapsed };
}

/** The finale as the screen last read it, and when. */
type Seen = Readonly<{ finale: FinaleView | null; at: number }>;

/**
 * When the reveal started on this screen, or null when it shows the full list at once: a screen that opens after the
 * reveal, or that was out of touch for long while it happened, never plays it late. `started` is what it knew before
 * this answer.
 */
export function revealStart(
  before: Seen | undefined,
  finale: FinaleView | null,
  now: number,
  started: number | null,
): number | null {
  if (finale?.phase !== "reveal") {
    return null;
  }
  if (before === undefined || before.finale === null || before.finale.phase === "reveal") {
    return started;
  }
  return now - before.at < REVEAL_LATE_MS ? now : null;
}
