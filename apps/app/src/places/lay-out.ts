import {
  boxAt,
  crowds,
  groupsOf,
  letteringOf,
  pointOf,
  wideOf,
  type Box,
  type Group,
  type Lettering,
  type Marker,
  type Named,
  type Reach,
} from "#src/places/board.ts";
import type { Point } from "#src/places/lens.ts";
import type { Spot, SpotQuest } from "#src/places/spots.ts";

/** Where the pins, their clusters and the names of places stand on the paper at one closeness. */

/** From this many pins on they are small, and only the chosen one and the next stop say what they give. */
const MANY = 25;

/** How big pins are: `small` from 25 on a map. The next stop has its brass around it on every map. */
const REACH = {
  next: { side: 23, above: 48, below: 19 },
  plated: { side: 18, above: 43, below: 19 },
  quest: { side: 18, above: 43, below: 3 },
  small: { side: 15, above: 34, below: 3 },
  place: { side: 15, above: 15, below: 15 },
} as const satisfies Record<string, Reach>;

/** Where a finger meets a pin, around the point it points to: larger than what is drawn. */
export const TOUCH = {
  head: { side: 23, above: 47, below: 21 },
  sign: { side: 23, above: 23, below: 23 },
} as const satisfies Record<string, Reach>;

/** What a quest still gives stands under its pin; what it gave is only on its card. */
export const givesOf = ({ view }: SpotQuest): string | null =>
  view.look === "done" ? null : view.points;

export const isSmall = ({ next }: Spot, count: number): boolean => count >= MANY && !next;

export function reachOf({ quest, next }: Spot, small: boolean): Reach {
  if (quest === null) return REACH.place;
  if (next) return REACH.next;
  if (small) return REACH.small;
  return givesOf(quest) === null ? REACH.quest : REACH.plated;
}

/** How big "You are here" is, and how far off its pin. */
export const HERE = { height: 20, side: 8, off: 5 } as const;

/** Nearer to the upper edge than this, a word over a pin would be cut. */
const EDGE = 78;
/** Whether such a word stands under this point, which is given in the size it is seen in. */
export const isLow = ({ y }: Point): boolean => y < EDGE;

/** "You are here" on the paper, so that no name is lettered under it. */
function hereBox(word: string, at: Point, { above, below }: Reach): Box {
  const width = wideOf(word) + HERE.side * 2;
  const y = isLow(at) ? at.y + below + HERE.off : at.y - above - HERE.off - HERE.height;
  return { x: at.x - width / 2, y, width, height: HERE.height };
}

export type Laid = Readonly<{
  groups: readonly Group<Spot>[];
  letters: readonly Lettering[];
  markers: readonly Marker<Spot>[];
}>;

/**
 * Whether the next stop stands for the sign of its own place: they are so close that a finger could not tell them apart, and
 * the lantern has the name of the place under it instead.
 */
const standsFor = (next: Marker<Spot> | undefined, { item, at, touch }: Marker<Spot>): boolean =>
  next !== undefined &&
  item.goal &&
  !item.here &&
  crowds({ at: next.at, touch: next.touch }, { at, touch });

/** The names in the order they may choose their room: where the next stop is, the chosen place, then all others. */
function namesOf(groups: readonly Group<Spot>[], chosen: string | undefined): readonly Named[] {
  const alone = groups.flatMap(({ items: [spot, ...others], at, reach }) =>
    spot === undefined || others.length > 0 ? [] : [{ spot, at, reach }],
  );
  const signed = alone.some(({ spot }) => spot.goal);
  const named = alone.flatMap(({ spot, at, reach }) => {
    const place = spot.quest === null ? spot.name : spot.next && !signed ? spot.place : "";
    const first = spot.next || spot.goal;
    const turn = first ? 0 : spot.id === chosen ? 1 : 2;
    return place === "" ? [] : [{ id: spot.id, name: place, at, reach, first, turn }];
  });
  return [...named].sort((one, other) => one.turn - other.turn);
}

/** Where everything stands at this closeness: in the size it is seen in, not in that of the paper. */
export function layOut(
  spots: readonly Spot[],
  {
    chosen,
    picture,
    zoom,
    here,
  }: Readonly<{ chosen: string | undefined; picture: Box; zoom: number; here: string }>,
): Laid {
  const all = spots.map((spot): Marker<Spot> => {
    const { x, y } = pointOf(spot, picture);
    const reach = reachOf(spot, isSmall(spot, spots.length));
    const touch = spot.quest === null ? TOUCH.sign : TOUCH.head;
    return { item: spot, at: { x: x * zoom, y: y * zoom }, reach, touch, clear: spot.next };
  });
  const next = all.find(({ item }) => item.next);
  const markers = all.filter((marker) => marker.item.id === chosen || !standsFor(next, marker));
  const within = {
    x: picture.x * zoom,
    y: picture.y * zoom,
    width: picture.width * zoom,
    height: picture.height * zoom,
  };
  const goals = markers.flatMap(({ item }) => (item.goal ? [item.id] : []));
  const alone = [next?.item.id, chosen, ...goals].filter((id) => id !== undefined);
  const groups = groupsOf(markers, alone, within);
  const said = groups.flatMap(({ items: [spot, ...others], at, reach }) =>
    spot?.here === true && others.length === 0 ? [hereBox(here, at, reach)] : [],
  );
  const taken = [...groups.map(({ at, reach }) => boxAt(at, reach)), ...said];
  return { groups, letters: letteringOf(namesOf(groups, chosen), taken, within), markers };
}
