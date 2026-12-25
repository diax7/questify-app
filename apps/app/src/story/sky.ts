import { GATE, UNITS, type Spot, type View } from "#src/story/finish-view.ts";
import { liesAt, type NightStage } from "#src/story/night-stage.ts";

/** Where the hills begin, and the sky ends, in units of the painting. */
export const HILLS = 446;

/** The free sky in a view of the painted night, in units: from `x` so `wide`, and from `top` down to the hills. */
export type Room = Readonly<{
  x: number;
  wide: number;
  top: number;
  foot: number;
  /** How many units one point of the window is. */
  point: number;
}>;

/** The sky one sees from a view, from `clear` points under the window's upper edge. */
export function roomOf(stage: NightStage, view: View, clear: number): Room {
  const { frame } = stage;
  const lies = liesAt(stage, view);
  const point = UNITS.width / lies.width;
  return {
    x: (frame.x - lies.x) * point,
    wide: frame.width * point,
    top: (frame.y + clear - lies.y) * point,
    foot: HILLS,
    point,
  };
}

/** Something that hangs in the sky: its middle, and how high it is. */
export type Hung = Spot & Readonly<{ size: number }>;

export const within = (value: number, least: number, most: number): number =>
  Math.max(least, Math.min(most, value));

const middleOf = ({ x, wide }: Room): number => x + wide / 2;

/** How wide a lantern is for its height. */
export const SLIM = 0.55;
/** Night that stays free at both sides, in points. */
const SIDE = 26;
/** A line in the sky: straight from one of its spots to the next. */
type Line = readonly Spot[];

/** How far each spot of a line lies along it. */
function reached(line: Line): readonly number[] {
  let far = 0;
  return line.map((spot, index) => {
    const before = line[index - 1] ?? spot;
    far += Math.hypot(spot.x - before.x, spot.y - before.y);
    return far;
  });
}

/** The spots at these shares of a line's length. */
export function spotsAlong(line: Line, shares: readonly number[]): readonly Spot[] {
  const far = reached(line);
  const whole = far.at(-1) ?? 0;
  return shares.map((share) => {
    const at = within(share, 0, 1) * whole;
    const next = Math.max(
      1,
      far.findIndex((one) => one >= at),
    );
    const [from, to] = [line[next - 1] ?? GATE, line[next] ?? line[next - 1] ?? GATE];
    const [begins, ends] = [far[next - 1] ?? 0, far[next] ?? 0];
    const part = ends > begins ? (at - begins) / (ends - begins) : 0;
    return { x: from.x + (to.x - from.x) * part, y: from.y + (to.y - from.y) * part };
  });
}

const evenly = (count: number): readonly number[] =>
  Array.from({ length: count }, (_, index) => (count < 2 ? 0.5 : index / (count - 1)));

/**
 * The arch of honour, in points: how high its lanterns are, how far from the middle it stands at most, how far its legs go
 * down past the medal, and how close two lanterns hang, in heights of one.
 */
const ARCH = { least: 38, most: 46, share: 0.118, wide: 190, legs: 44, apart: 1.26 } as const;
const HALF_TURN = 40;

/**
 * The arch of lanterns over a medal, from its left foot over the top to its right one: as wide as the window allows, its
 * highest lantern hangs right under the top of the room, and one of them stands exactly in the middle.
 */
export function archIn(room: Room, medal: Hung): readonly Hung[] {
  const { wide, top, point } = room;
  const size = within(wide * ARCH.share, ARCH.least * point, ARCH.most * point);
  const x = middleOf(room);
  const half = Math.min(wide / 2 - SIDE * point - (size * SLIM) / 2, ARCH.wide * point);
  const highest = top + size / 2;
  const foot = medal.y + medal.size / 2 + ARCH.legs * point;
  const high = Math.min(half * 1.25, (foot - highest) * 0.72);
  const line: Line = [
    { x: x - half, y: foot },
    ...Array.from({ length: HALF_TURN + 1 }, (_, index) => {
      const turn = (index / HALF_TURN) * Math.PI;
      return { x: x - Math.cos(turn) * half, y: highest + (1 - Math.sin(turn)) * high };
    }),
    { x: x + half, y: foot },
  ];
  const pairs = Math.max(1, Math.round((reached(line).at(-1) ?? 0) / 2 / (size * ARCH.apart)));
  return spotsAlong(line, evenly(2 * pairs + 1)).map((spot) => ({ ...spot, size }));
}

/** From so many on the trail is full, and the number says how many there are. */
export const TRAIL_MOST = 24;
/** The first and the last lantern of a full trail, in points: it comes nearer. */
const NEAR = { from: 12, to: 32 } as const;
/** How much larger a few of them are. */
const FEW = 2;
/**
 * How a trail goes up: its bends, by how far from the middle they are as a share of the way to the side, and how far up from
 * the hills; the side of what hangs there that it ends at; and how far from the middle it is right under that. The first
 * bend goes to the side a person reads to.
 */
export type Course = Readonly<{
  bends: readonly (readonly [number, number])[];
  ends: 1 | -1;
  round: number;
}>;
/** From one side of the sky to the other. */
const ACROSS: Course = {
  bends: [
    [0.3, 0.03],
    [0.88, 0.2],
    [0.1, 0.36],
    [-0.84, 0.52],
    [-1, 0.79],
  ],
  ends: -1,
  round: 0.84,
};
/** Up at one side, where words stand in the middle. */
export const ASIDE: Course = {
  bends: [
    [0.5, -0.05],
    [0.88, 0.05],
    [1, 0.3],
    [1, 0.62],
    [0.92, 0.88],
  ],
  ends: 1,
  round: 0.92,
};
/** It needs so much sky to go across, in points. */
const HIGH = 220;

/** The way to something in the sky: across it, or up at one side where there is little of it. */
export const courseTo = ({ foot, point }: Room, { y, size }: Hung): Course =>
  foot - y - size / 2 < HIGH * point ? ASIDE : ACROSS;

/** So many straight pieces make a bend round. */
const ROUND = 12;

/** One coordinate of a smooth line through four stops, between the second and the third. */
const smooth = (a: number, b: number, to: number, d: number, t: number): number =>
  0.5 *
  (2 * b +
    (to - a) * t +
    (2 * a - 5 * b + 4 * to - d) * t * t +
    (3 * b - a - 3 * to + d) * t * t * t);

/** A smooth line through all of these stops. */
function winding(stops: Line): Line {
  const at = (index: number): Spot => stops[within(index, 0, stops.length - 1)] ?? GATE;
  const last = stops.length - 1;
  const bends = Array.from({ length: last }, (_, index) =>
    Array.from({ length: ROUND }, (_piece, piece) => {
      const [a, b, to, d] = [at(index - 1), at(index), at(index + 1), at(index + 2)];
      const t = piece / ROUND;
      return { x: smooth(a.x, b.x, to.x, d.x, t), y: smooth(a.y, b.y, to.y, d.y, t) };
    }),
  );
  return [...bends.flat(), at(last)];
}

/** The way a player's evening went: it winds up from the lit gate, and ends beside what it came to. */
export type Trail = Readonly<{
  line: Line;
  /** The sparks that show the way between the lanterns, also where there are few of them. */
  sparks: readonly Hung[];
  /** How far along it each lantern stands, from the gate up. */
  shares: readonly number[];
  lanterns: readonly Hung[];
}>;

/** How far apart two sparks are, and how large the first and the last of them, in points. */
const SPARK = { apart: 15, from: 1.4, to: 3.2 } as const;

function sparksOn(line: Line, point: number): readonly Hung[] {
  const count = Math.round((reached(line).at(-1) ?? 0) / (SPARK.apart * point));
  const shares = evenly(count);
  return spotsAlong(line, shares).map((spot, index) => ({
    ...spot,
    size: (SPARK.from + (SPARK.to - SPARK.from) * (shares[index] ?? 0)) * point,
  }));
}

/** How high a lantern of a trail of so many is, this far along it. */
const nearer = (share: number, count: number): number =>
  (NEAR.from + (NEAR.to - NEAR.from) * share) * within(TRAIL_MOST / 2 / Math.max(1, count), 1, FEW);

/** The lanterns at these spots, in points: where they hang close to each other none is larger than its room. */
function hungAt(spots: Line, shares: readonly number[], point: number): readonly Hung[] {
  return spots.map((spot, index) => {
    const next = spots[index + 1] ?? spots[index - 1];
    const apart = next === undefined ? Infinity : Math.hypot(next.x - spot.x, next.y - spot.y);
    return { ...spot, size: Math.min(nearer(shares[index] ?? 0, spots.length) * point, apart) };
  });
}

/** How far to the side the middle of a trail's last lantern may be. */
const aside = ({ wide, point }: Room): number => wide / 2 - (SIDE + (NEAR.to * SLIM) / 2) * point;

/** The widest anything gets that stands under the end of a trail, and the air at both of its sides, in points. */
const COLUMN = { most: 320, air: 25 } as const;

/** How wide something may be right under the end of a trail that goes round it, in points. */
export const columnIn = (room: Room, { round }: Course): number =>
  Math.min(COLUMN.most, 2 * ((aside(room) * round) / room.point - COLUMN.air));

/** The trail to what hangs in the sky, `beside` it by so many points, with this many lanterns on it. */
export function trailTo(
  room: Room,
  end: Hung,
  { count, beside, rtl }: Readonly<{ count: number; beside: number; rtl: boolean }>,
  { bends, ends }: Course = ACROSS,
): Trail {
  const { foot, point } = room;
  const x = middleOf(room);
  const half = aside(room);
  const side = rtl ? -1 : 1;
  const line = winding([
    { x: GATE.x, y: GATE.y - 12 },
    ...bends.map(([far, up]) => ({ x: x + far * half * side, y: foot + (end.y - foot) * up })),
    { x: x + ends * Math.min(half, beside * point) * side, y: end.y },
  ]).map((spot) => ({ ...spot, x: within(spot.x, x - half, x + half) }));
  const shown = Math.min(TRAIL_MOST, Math.max(0, Math.floor(count)));
  // They stand closer to each other where they are far away.
  const shares = Array.from({ length: shown }, (_, index) => ((index + 1) / (shown + 0.6)) ** 1.25);
  const lanterns = hungAt(spotsAlong(line, shares), shares, point);
  return { line, sparks: sparksOn(line, point), shares, lanterns };
}
