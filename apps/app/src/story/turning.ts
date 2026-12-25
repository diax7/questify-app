/** Which page of the story is open, how far a person has come, and which way the last turn went. */
export type Place = Readonly<{
  index: number;
  furthest: number;
  /** 1 on, -1 back, 0 for the page the story opens with. */
  way: 1 | -1 | 0;
  /** The page is open for the first time: what happens on it happens now, and never again. */
  first: boolean;
}>;

export const OPENED: Place = { index: 0, furthest: 0, way: 0, first: true };

/** One page on or back. The story ends with its last page, and does not go round. */
export function turned(place: Place, by: 1 | -1, count: number): Place {
  const index = place.index + by;
  if (index < 0 || index >= count) return place;
  const { furthest } = place;
  return { index, furthest: Math.max(furthest, index), way: by, first: index > furthest };
}

/** How far a finger goes before it means the page. */
const MEANT = 12;
/** How much more to the side than up or down. */
const FLAT = 1.4;

/** A finger that goes sideways turns the page; one that goes up or down scrolls it. */
export const goesAside = (dx: number, dy: number): boolean =>
  Math.abs(dx) > MEANT && Math.abs(dx) > FLAT * Math.abs(dy);
