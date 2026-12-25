import {
  eventDock,
  isListed,
  type EventDockItem,
  type HomeKey,
  type LayoutList,
  type PlayerTab,
} from "@questify/shared";

/** Moves an item to a place in the order (clamped to the list); anything unknown leaves the list as it was. */
export function moveTo<K extends string>(
  list: LayoutList<K>,
  key: K,
  index: number,
): LayoutList<K> {
  const from = list.order.indexOf(key);
  if (from === -1) {
    return list;
  }
  const rest = list.order.filter((item) => item !== key);
  const to = Math.min(Math.max(index, 0), rest.length);
  return { ...list, order: [...rest.slice(0, to), key, ...rest.slice(to)] };
}

/** Moves an item one place earlier (-1) or later (1). */
export function moveBy<K extends string>(list: LayoutList<K>, key: K, step: -1 | 1): LayoutList<K> {
  return moveTo(list, key, list.order.indexOf(key) + step);
}

/**
 * Moves an item to a place among the ones that `move`; the others keep the places they have in the whole order. Home's
 * order also names what stands on the town, and the bar's names Scan and Profile, which an older app still reads.
 */
export function moveAmong<K extends string>(
  list: LayoutList<K>,
  key: K,
  index: number,
  moves: (key: K) => boolean,
): LayoutList<K> {
  const moved = moveTo({ order: list.order.filter(moves), hidden: [] }, key, index).order;
  let next = 0;
  return {
    ...list,
    order: list.order.map((item) => (moves(item) ? (moved[next++] ?? item) : item)),
  };
}

/** The place among the items that `move`, for one put down at this row of a list that has others between them. */
export const placeAmong = <K>(
  rows: readonly K[],
  key: K,
  row: number,
  moves: (key: K) => boolean,
): number =>
  rows
    .filter((other) => other !== key)
    .slice(0, row)
    .filter(moves).length;

/** The part of Home that has an order. What stands on the town at its top is not in it: those places never move. */
export const listedHome = (home: LayoutList<HomeKey>): readonly HomeKey[] =>
  home.order.filter(isListed);

/** Home with a block or card at another place of that part. */
export const moveInHome = (
  home: LayoutList<HomeKey>,
  key: HomeKey,
  place: number,
): LayoutList<HomeKey> => moveAmong(home, key, place, isListed);

/**
 * Shows or hides an item. A protected item is always shown: asking to hide it changes nothing (the server refuses it too,
 * FR-1750), so the editor cannot build a layout the server will turn down.
 */
export function setShown<K extends string>(
  list: LayoutList<K>,
  key: K,
  shown: boolean,
  protectedKeys: ReadonlySet<K>,
): LayoutList<K> {
  const hidden = list.hidden.filter((item) => item !== key);
  if (shown || protectedKeys.has(key)) {
    return { ...list, hidden };
  }
  return { ...list, hidden: [...hidden, key] };
}

/** Where an item stands among the whole list, counted from 1, for the words read aloud after a move. */
export function positionOf<K extends string>(list: LayoutList<K>, key: K): number {
  return list.order.indexOf(key) + 1;
}

const movable = (tab: PlayerTab) => tab !== "scan" && tab !== "profile";

/** The new dock derives Map from Quests and places Scan and Profile itself. */
export function movableTabs(bar: LayoutList<PlayerTab>): LayoutList<PlayerTab> {
  return { ...bar, order: bar.order.filter(movable) };
}

/** Keep the two fixed keys where older clients expect them, including on custom layouts. */
export function applyTabOrder(
  saved: LayoutList<PlayerTab>,
  changes: LayoutList<PlayerTab>,
): LayoutList<PlayerTab> {
  const tabs = changes.order.filter(movable);
  let index = 0;
  return {
    order: saved.order.map((tab) => (movable(tab) ? (tabs[index++] ?? tab) : tab)),
    hidden: changes.hidden.filter(movable),
  };
}

/**
 * Every place of the app's bar in the order the bar has them: the ones it draws, and what it does not draw now (hidden, or
 * its feature is off) behind the page it follows, on the side of Scan it has in the whole bar.
 */
export function barPlaces(
  featureOn: (key: string) => boolean,
  { order, hidden }: LayoutList<PlayerTab>,
): readonly EventDockItem[] {
  const shown = order.filter((tab) => !hidden.includes(tab));
  const places = eventDock(featureOn, shown);
  const whole = eventDock(() => true, order);
  const pages = whole.filter((item) => item !== "scan");
  for (const [index, page] of pages.entries()) {
    if (places.includes(page)) continue;
    const before = pages[index - 1];
    const next = before === undefined ? 0 : places.indexOf(before) + 1;
    const pastScan = places[next] === "scan" && whole.indexOf(page) > whole.indexOf("scan");
    places.splice(pastScan ? next + 1 : next, 0, page);
  }
  return places;
}
