import { MAP_LIMITS } from "@questify/shared";

/** Where things stand on an event's map: all of it is plain arithmetic, and left is left in both languages. */

/** A place on a map, in thousandths of its width and its height from its top left. */
export type Spot = Readonly<{ x: number; y: number }>;

const MIDDLE: Spot = { x: MAP_LIMITS.scale / 2, y: MAP_LIMITS.scale / 2 };

const whole = (value: number): number => Math.min(MAP_LIMITS.scale, Math.max(0, Math.round(value)));

/** The nearest place that is on the map. */
export const onMap = ({ x, y }: Spot): Spot => ({ x: whole(x), y: whole(y) });

export const sameSpot = (one: Spot, other: Spot): boolean => one.x === other.x && one.y === other.y;

/** So far a pointer has gone, or so far from the map's top left it is, as a part of the map. */
export const partOf = (
  { x, y }: Readonly<{ x: number; y: number }>,
  { width, height }: Readonly<{ width: number; height: number }>,
): Spot => ({ x: (x / width) * MAP_LIMITS.scale, y: (y / height) * MAP_LIMITS.scale });

const ARROWS: Readonly<Record<string, Spot>> = {
  ArrowLeft: { x: -1, y: 0 },
  ArrowRight: { x: 1, y: 0 },
  ArrowUp: { x: 0, y: -1 },
  ArrowDown: { x: 0, y: 1 },
};

/** One step of an arrow key: a hundredth of the map, or five of them with Shift. */
const STEP = 10;
const FAR = 50;

/** Where an arrow key takes a pin; undefined for any other key. */
export function stepOf({ x, y }: Spot, key: string, far: boolean): Spot | undefined {
  const way = ARROWS[key];
  const step = far ? FAR : STEP;
  return way && onMap({ x: x + way.x * step, y: y + way.y * step });
}

/** Two pins nearer than this hide each other. */
const APART = 90;
const RINGS = 5;
const AROUND = 8;

const far = (one: Spot, other: Spot): number => Math.hypot(one.x - other.x, one.y - other.y);

/** Where something new starts: in the middle, or as near to it as nothing else stands. */
export function freeSpot(taken: readonly Spot[]): Spot {
  const around = Array.from({ length: RINGS }, (_, ring) =>
    Array.from({ length: AROUND }, (_unused, turn) => {
      const angle = (turn / AROUND) * 2 * Math.PI;
      const away = (ring + 1) * APART;
      return onMap({
        x: MIDDLE.x + Math.cos(angle) * away,
        y: MIDDLE.y + Math.sin(angle) * away,
      });
    }),
  ).flat();
  return (
    [MIDDLE, ...around].find((spot) => taken.every((other) => far(spot, other) >= APART)) ?? MIDDLE
  );
}

type Size = Readonly<{ width: number; height: number }>;
type Box = Size & Readonly<{ x: number; y: number }>;

/** What a sign takes up around the point it stands for, in pixels. */
export type Reach = Readonly<{ side: number; above: number; below: number }>;

/** A pin with its name, as large as the name is drawn. */
export type Named = Size &
  Readonly<{
    id: string;
    at: Spot;
    reach: Reach;
    /** Its name shows whatever it covers: somebody has chosen it. */
    always?: boolean;
  }>;

/** Where the name of a pin has room. */
export type NameSide = "under" | "over";

const covers = (one: Box, other: Box): boolean =>
  one.x < other.x + other.width &&
  other.x < one.x + one.width &&
  one.y < other.y + other.height &&
  other.y < one.y + one.height;

const isOn = (box: Box, map: Size): boolean =>
  box.x >= 0 && box.y >= 0 && box.x + box.width <= map.width && box.y + box.height <= map.height;

const pointOn = (at: Spot, map: Size) => ({
  x: (at.x / MAP_LIMITS.scale) * map.width,
  y: (at.y / MAP_LIMITS.scale) * map.height,
});

/** The two places of a name: in the middle of its pin, and near an edge as far from it as keeps the name on the map. */
function placesOf({ at, reach, width, height }: Named, map: Size): Readonly<Record<NameSide, Box>> {
  const point = pointOn(at, map);
  const x = Math.max(0, Math.min(point.x - width / 2, map.width - width));
  return {
    under: { x, y: point.y + reach.below, width, height },
    over: { x, y: point.y - reach.above - height, width, height },
  };
}

/** Where a name has room; the one that always shows takes the side that is on the map. */
function sideOf(pin: Named, free: (box: Box) => boolean, map: Size): NameSide | undefined {
  const { under, over } = placesOf(pin, map);
  if (free(under)) {
    return "under";
  }
  if (free(over)) {
    return "over";
  }
  return pin.always === true ? (isOn(under, map) ? "under" : "over") : undefined;
}

/**
 * The names that can stand on a map as large as `map`: under their pin, else over it, where they cover no pin, no other
 * name and no edge. Whoever is first in the list chooses first. The name of a pin that is not in the answer shows once
 * somebody points at the pin.
 */
export function roomForNames(pins: readonly Named[], map: Size): ReadonlyMap<string, NameSide> {
  const taken: Box[] = pins.map(({ at, reach: { side, above, below } }) => {
    const point = pointOn(at, map);
    return { x: point.x - side, y: point.y - above, width: side * 2, height: above + below };
  });
  const free = (box: Box): boolean => isOn(box, map) && taken.every((other) => !covers(box, other));
  const sides = new Map<string, NameSide>();
  for (const pin of pins) {
    const side = sideOf(pin, free, map);
    if (side !== undefined) {
      sides.set(pin.id, side);
      taken.push(placesOf(pin, map)[side]);
    }
  }
  return sides;
}
