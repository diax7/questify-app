import { EXPEDITION } from "@questify/shared";
import type { Animated } from "react-native";
import type { Point } from "#src/motion/plan.ts";

const beat = EXPEDITION.motion;

/**
 * A stop that has just been finished, on one clock in milliseconds: the seal lands, its lantern catches light, the light
 * runs along the road, and the fennec stands at the next stop. Everything that moves reads this one value.
 */
export type Playing = Readonly<{
  /** The quest that was finished. */
  id: string;
  clock: Animated.Value;
  /** It was the next stop until now, so the fennec leaves it and walks on. */
  walks: boolean;
  /** How many stones its road has. */
  steps: number;
  /** The stage it finished, whose flag goes up. */
  stage: string | null;
  /** It was the last one of all: the gate opens. */
  last: boolean;
  /** The light's way to the next stop, from the top of its own row. */
  run: Run;
}>;

/** Where the light is at which time. */
export type Run = Readonly<{
  times: readonly number[];
  x: readonly number[];
  y: readonly number[];
}>;

export type Span = readonly [from: number, to: number];

/** The light has reached the next stop. */
const THERE = beat.stamp + beat.reveal + beat.wait;

export const SPANS = {
  /** The icon turns into the seal, and the fennec goes. */
  seal: [0, beat.stamp],
  /** The lamp of its post burns; a finished stage raises its flag. */
  lamp: [beat.stamp, beat.stamp + beat.reveal],
  /** The light on its way. */
  road: [beat.stamp, THERE],
  /** The fennec and the card of the next stop, or the gate that opens. */
  next: [THERE, THERE + beat.arrive],
} as const satisfies Record<string, Span>;

export const MOMENT = SPANS.next[1];

/** When a stone catches light. Those of a long road follow one another faster, so the last one is lit in time. */
export function stoneSpan(step: number, steps: number): Span {
  const [start, end] = SPANS.road;
  const gap = Math.min(beat.stagger, (end - start - beat.arrive) / Math.max(1, steps - 1));
  const from = start + step * gap;
  return [from, from + beat.arrive];
}

/** The light's way over the stones, from the lamp to the next stop, at one speed. */
export function runOf(lamp: Point, stones: readonly Point[], next: Point): Run {
  const [start, end] = SPANS.road;
  const points = [lamp, ...stones, next];
  const lengths = points.map((point, index) => {
    const last = points[index - 1] ?? point;
    return Math.hypot(point.x - last.x, point.y - last.y);
  });
  const whole = lengths.reduce((sum, length) => sum + length, 0) || 1;
  let walked = 0;
  const times = lengths.map((length) => {
    walked += length;
    return start + ((end - start) * walked) / whole;
  });
  return { times, x: points.map((point) => point.x), y: points.map((point) => point.y) };
}

/** A part of the clock as what it does to a part: from the first value to the second, and still before and after it. */
export const during = <Value extends number | string>(
  clock: Animated.Value,
  [from, to]: Span,
  values: readonly [Value, Value],
) =>
  clock.interpolate({
    inputRange: [from, to],
    outputRange: [...values] as string[] | number[],
    extrapolate: "clamp",
  });

/** What the moment brings from the first value to the second. Without a moment it is there already. */
export const brought = <Value extends number | string>(
  playing: Pick<Playing, "clock"> | undefined,
  span: Span,
  values: readonly [Value, Value],
) => (playing === undefined ? values[1] : during(playing.clock, span, values));
