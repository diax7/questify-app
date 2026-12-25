import type { Point, Size } from "#src/places/lens.ts";

/** Pins, their names and their groups on a map: where each stands so that none covers another. All of it is plain arithmetic. */

export type Box = Readonly<{ x: number; y: number; width: number; height: number }>;

/** A blank plan is as wide as an organizer sees it while placing pins. */
const PLAN = 4 / 3;

/** The window on the paper: as wide as there is room, in the shape of the picture, never a slit and never higher than `most`. */
export function windowOf(picture: Size | undefined, room: number, most: number): Size {
  const shape = picture === undefined ? PLAN : picture.width / picture.height;
  const least = Math.min(most, room * 0.56);
  const height = Math.min(most, Math.max(least, room / shape));
  // A tall picture makes a narrow window, a very tall one still one that fingers find their way in.
  const width = Math.min(room, Math.max(room * 0.62, height * shape));
  return { width: Math.round(width), height: Math.round(height) };
}

/** Where the whole picture lies in the window. */
export function pictureIn(picture: Size | undefined, frame: Size): Box {
  if (picture === undefined) return { x: 0, y: 0, ...frame };
  const by = Math.min(frame.width / picture.width, frame.height / picture.height);
  const width = picture.width * by;
  const height = picture.height * by;
  return { x: (frame.width - width) / 2, y: (frame.height - height) / 2, width, height };
}

/** Where a pin points to on the paper: its place is in thousandths of the picture. */
export const pointOf = (pin: Point, picture: Box): Point => ({
  x: picture.x + (pin.x / 1000) * picture.width,
  y: picture.y + (pin.y / 1000) * picture.height,
});

/** What a pin takes up around the point it points to. */
export type Reach = Readonly<{ side: number; above: number; below: number }>;

export const boxAt = ({ x, y }: Point, { side, above, below }: Reach): Box => ({
  x: x - side,
  y: y - above,
  width: side * 2,
  height: above + below,
});

/** How much of the smaller of two boxes the other covers, 0 to 1. */
export function covers(one: Box, other: Box): number {
  const wide = Math.min(one.x + one.width, other.x + other.width) - Math.max(one.x, other.x);
  const high = Math.min(one.y + one.height, other.y + other.height) - Math.max(one.y, other.y);
  if (wide <= 0 || high <= 0) return 0;
  return (wide * high) / Math.min(one.width * one.height, other.width * other.height);
}

/** `reach` is what is drawn of a pin, `touch` where a finger meets it. A `clear` one has nothing at its sides either. */
export type Marker<T> = Readonly<{
  item: T;
  at: Point;
  reach: Reach;
  touch: Reach;
  clear?: boolean;
}>;
export type Group<T> = Readonly<{ key: string; items: readonly T[]; at: Point; reach: Reach }>;

/** Two pins may touch; from here on one takes the other from the finger. */
const CROWDS = 0.24;
/** The same for one that has to be clear to see. */
const NEARS = 0.08;
/** The ring that stands for several pins: a finger's width. */
export const RING: Reach = { side: 22, above: 22, below: 22 };

type Standing = Readonly<{ at: Point; touch: Reach; clear?: boolean }>;

/** Whether two pins are too close for a finger to tell them apart. */
export const crowds = (one: Standing, other: Standing): boolean =>
  covers(boxAt(one.at, one.touch), boxAt(other.at, other.touch)) >
  (one.clear || other.clear ? NEARS : CROWDS);

const middle = (points: readonly Point[]): Point => ({
  x: points.reduce((sum, { x }) => sum + x, 0) / points.length,
  y: points.reduce((sum, { y }) => sum + y, 0) / points.length,
});

type Joining<T> = Omit<Marker<T>, "item" | "at" | "reach" | "touch"> & {
  items: { item: T; at: Point }[];
  at: Point;
  reach: Reach;
  touch: Reach;
};

const joining = <T>({ item, ...marker }: Marker<T>): Joining<T> => ({
  ...marker,
  items: [{ item, at: marker.at }],
});

/** Takes in every group that crowds this one. The ring moves with each, so it looks around once more. */
function gather<T>(into: Joining<T>, groups: Set<Joining<T>>): void {
  for (let near = nearTo(into, groups); near !== undefined; near = nearTo(into, groups)) {
    groups.delete(near);
    into.items.push(...near.items);
    into.at = middle(into.items.map(({ at }) => at));
    into.reach = RING;
    into.touch = RING;
  }
}

const nearTo = <T>(one: Joining<T>, groups: Set<Joining<T>>): Joining<T> | undefined =>
  [...groups].find((other) => other !== one && crowds(one, other));

/** How far a sign may stand beside its spot, and in how many directions it looks for room. */
const ASIDE = { step: 4, most: 56, ways: 16 } as const;

const holds = ({ x, y, width, height }: Box, at: Point): boolean =>
  at.x >= x && at.y >= y && at.x <= x + width && at.y <= y + height;

/**
 * Where a pin stands that a lonely one would take from the finger: beside it, no further than it has to, as a map maker
 * moves the sign of a village off the sign of a town. Closer up both stand where they are. It stays when there is no room.
 */
function aside(one: Standing, others: readonly Standing[], within: Box | undefined): Point {
  const free = (at: Point) =>
    (within === undefined || holds(within, at)) &&
    others.every((other) => !crowds({ at, touch: one.touch }, other));
  if (free(one.at)) return one.at;
  for (let far: number = ASIDE.step; far <= ASIDE.most; far += ASIDE.step)
    for (let way = 0; way < ASIDE.ways; way += 1) {
      const turn = (way / ASIDE.ways) * Math.PI * 2;
      const at = { x: one.at.x + Math.cos(turn) * far, y: one.at.y + Math.sin(turn) * far };
      if (free(at)) return at;
    }
  return one.at;
}

/**
 * Pins that a finger could not tell apart become one ring with their number, in the middle between them. A ring can crowd
 * the next pin in turn, so this goes on until none does. Those in `alone` never join, and the first of them never moves:
 * the next stop and the chosen place are always there themselves, and what they crowd steps aside.
 */
export function groupsOf<T extends Readonly<{ id: string }>>(
  markers: readonly Marker<T>[],
  alone: readonly string[] = [],
  within?: Box,
): readonly Group<T>[] {
  const groups = new Set(
    markers.filter(({ item }) => !alone.includes(item.id)).map((marker) => joining(marker)),
  );
  // One that was taken in on the way is no longer in the set, and is not visited.
  for (const group of groups) gather(group, groups);
  const stands: Joining<T>[] = [];
  for (const id of new Set(alone)) {
    const marker = markers.find(({ item }) => item.id === id);
    if (marker !== undefined)
      stands.push({ ...joining(marker), at: aside(marker, stands, within) });
  }
  for (const group of groups)
    if (stands.some((one) => crowds(group, one)))
      group.at = aside(
        group,
        [...stands, ...groups].filter((one) => one !== group),
        within,
      );
  return [...groups, ...stands].map(({ items, at, reach }) => ({
    key: items.map(({ item }) => item.id).join("+"),
    items: items.map(({ item }) => item),
    at,
    reach,
  }));
}

export type Lettering = Readonly<{ id: string; name: string; box: Box; lines: number }>;
export type Named = Readonly<{
  id: string;
  name: string;
  at: Point;
  reach: Reach;
  /** It has to be there: it may stand beside its pin as well. */
  first?: boolean;
}>;

/** About how wide one letter of a name on the map is: Arabic ones join and are narrower. */
const letterOf = (name: string): number => (/[\u0600-\u06FF]/.test(name) ? 5.2 : 6.4);
/** About how wide these words are in one line on the map. */
export const wideOf = (words: string): number => Math.ceil(words.length * letterOf(words));
const LINE = 15;
/** The longest line of a name; a longer name takes two of them. */
const WIDEST = 92;

/** How big a name is on the paper, or null when it is too long to stand there. */
function sizeOf(name: string): Readonly<{ width: number; height: number; lines: number }> | null {
  const long = wideOf(name);
  if (long <= WIDEST) return { width: long + 10, height: LINE + 4, lines: 1 };
  // A line breaks between words, so two lines seldom hold twice as much as one.
  if (long > WIDEST * 1.7) return null;
  return { width: WIDEST + 10, height: LINE * 2 + 4, lines: 2 };
}

/** Where else a name that has to be there may stand: pushed to one side under or over its pin, then on either side of it. */
function besides(at: Point, { side, above, below }: Reach, { width, height }: Size): Box[] {
  const pushed = [0.15, 0.3, 0.45].flatMap((by) =>
    [at.y + below + 1, at.y - above - height - 1].flatMap((y) => [
      { x: at.x - width * (0.5 - by), y },
      { x: at.x - width * (0.5 + by), y },
    ]),
  );
  const heights = [at.y + (below - above - height) / 2, at.y - height / 2, at.y + below - height];
  const sides = heights.flatMap((y) => [
    { x: at.x + side + 2, y },
    { x: at.x - side - 2 - width, y },
  ]);
  return [...pushed, ...sides].map((spot) => ({ ...spot, width, height }));
}

/**
 * The names that can stand on the map: under their pin, else over it, and only where they cover no pin, no other name and no
 * edge. The first in the list have the first choice. A name that finds no room is on the card and in the list.
 */
export function letteringOf(
  named: readonly Named[],
  taken: readonly Box[],
  within: Box,
): readonly Lettering[] {
  const boxes = [...taken];
  const free = (box: Box): boolean =>
    box.x >= within.x &&
    box.y >= within.y &&
    box.x + box.width <= within.x + within.width &&
    box.y + box.height <= within.y + within.height &&
    boxes.every((other) => covers(box, other) === 0);
  return named.flatMap(({ id, name, at, reach, first = false }) => {
    const size = sizeOf(name);
    if (size === null) return [];
    const { width, height, lines } = size;
    const x = at.x - width / 2;
    const box = [
      { x, y: at.y + reach.below + 1, width, height },
      { x, y: at.y - reach.above - height - 1, width, height },
      ...(first ? besides(at, reach, { width, height }) : []),
    ].find(free);
    if (box === undefined) return [];
    boxes.push(box);
    return [{ id, name, box, lines }];
  });
}

/** How close one has to look for pins of a ring to stand apart, up to `most`; null when they lie on the same spot. */
export function apartFrom<T extends Readonly<{ id: string }>>(
  markers: readonly Marker<T>[],
  most: number,
): number | null {
  for (let zoom = 1.2; zoom <= most; zoom += 0.2) {
    const closer = markers.map(({ at, ...marker }) => ({
      ...marker,
      at: { x: at.x * zoom, y: at.y * zoom },
    }));
    if (groupsOf(closer).length > 1) return Math.min(most, zoom + 0.2);
  }
  return null;
}
