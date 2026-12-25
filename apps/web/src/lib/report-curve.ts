import { MIN_GROUP_SIZE, groupCount } from "@questify/shared";
import type { Activity, Bucket } from "#src/lib/activity.ts";
import { axisTicks } from "#src/lib/analytics.ts";
import { drawnOf, toldOf, type Told } from "#src/lib/told.ts";

/** A place on the curve, in percent: from the left of its box, and from the top. */
export type Spot = Readonly<{ x: number; y: number }>;

/**
 * The event as one curve on paper: nothing on it moves, so everything it says is written beside it. It goes to a sponsor,
 * so an hour or a day with one to four finished quests lies on its base, like one with none.
 */
export type Curve = Readonly<{
  /** The numbers at its side, from its base up; the last is the top. */
  ticks: readonly number[];
  /** The base stands for everything under five, not for nothing alone. */
  hides: boolean;
  spots: readonly Spot[];
  /** The busiest hour or day. */
  peak: Spot & Readonly<{ at: string; value: number }>;
  /** The names under it: each day over its own hours, or some of the hours or days. */
  names: readonly Readonly<{ x: number; at: string }>[];
  /** Where a new day begins, when the hours of several days follow each other. */
  days: readonly number[];
  /** The names are days: with the hours of one day alone they are hours. */
  byDay: boolean;
}>;

/** At most this many names stand under it. */
const NAMES = 7;

/** A day with less of the curve than this, in percent, has no room for its name: it has only just begun. */
const NARROW = 8;

const dayOf = (at: string): string => at.slice(0, 10);

/** Every second, third … of them, so that no more are left than there is room for. */
const thinned = <Item>(items: readonly Item[]): readonly Item[] => {
  const step = Math.max(1, Math.ceil(items.length / NAMES));
  return items.filter((_, index) => index % step === 0);
};

/** Where each day of an hourly curve begins and ends, by the places of its hours. */
function daysIn(buckets: Activity["buckets"]): readonly Readonly<{ from: number; to: number }>[] {
  const starts = buckets.flatMap(({ at }, index) =>
    index === 0 || dayOf(at) !== dayOf(buckets[index - 1]?.at ?? "") ? [index] : [],
  );
  return starts.map((from, index) => ({ from, to: starts[index + 1] ?? buckets.length - 1 }));
}

/** What stands under the curve: each day over its own hours when there are several, else some of the hours or days. */
function namesOf(
  { unit, buckets }: Activity,
  across: (index: number) => number,
): Pick<Curve, "names" | "days" | "byDay"> {
  const days = unit === "hour" ? daysIn(buckets) : [];
  if (days.length < 2) {
    const names = thinned(buckets.map(({ at }, index) => ({ x: across(index), at })));
    return { names, days: [], byDay: unit !== "hour" };
  }
  const middles = days
    .filter(({ from, to }) => across(to) - across(from) >= NARROW)
    .map(({ from, to }) => ({
      x: (across(from) + across(to)) / 2,
      at: buckets[from]?.at ?? "",
    }));
  return {
    names: thinned(middles),
    days: days.slice(1).map(({ from }) => across(from)),
    byDay: true,
  };
}

/** How much of all that was finished a curve has to show: with more of it on the base it would tell another evening. */
const SHOWN = 2 / 3;

const sumOf = (values: readonly number[]): number => values.reduce((sum, value) => sum + value, 0);

/** The curve of an activity; null while it can show less than two hours or days, or too little of what was done. */
export function curveOf(activity: Activity): Curve | null {
  const { buckets } = activity;
  const heights = buckets.map(({ value }) => groupCount(value) ?? 0);
  const done = sumOf(buckets.map(({ value }) => value));
  if (heights.filter((height) => height > 0).length < 2 || sumOf(heights) < done * SHOWN) {
    return null;
  }
  const most = Math.max(...heights);
  const ticks = [0, ...axisTicks(most).filter((tick) => tick >= MIN_GROUP_SIZE)];
  const top = ticks.at(-1) ?? 1;
  const across = (index: number): number => (index / (buckets.length - 1)) * 100;
  const down = (height: number): number => 100 - (height / top) * 100;
  const busiest = heights.indexOf(most);
  return {
    ticks,
    hides: sumOf(heights) < done,
    spots: heights.map((height, index) => ({ x: across(index), y: down(height) })),
    peak: { x: across(busiest), y: down(most), at: buckets[busiest]?.at ?? "", value: most },
    ...namesOf(activity, across),
  };
}

/** One day of an event with few finished quests; without a height where its number is not told. */
export type DayBar = Readonly<{ at: string; count: Told; height: number | null }>;

/** At most this many days stand beside each other; a longer event is a curve of its days. */
const MOST_DAYS = 10;

/** What was finished on each day, from the hours or as it was counted. */
function daysOf({ buckets }: Activity): readonly Bucket[] {
  const days = new Map<string, number>();
  for (const { at, value } of buckets) {
    days.set(dayOf(at), (days.get(dayOf(at)) ?? 0) + value);
  }
  return [...days].map(([day, value]) => ({ at: `${day}T00:00`, value }));
}

/** The days beside each other; null when too few of them have a number to compare. */
function barsOf(days: readonly Bucket[]): readonly DayBar[] | null {
  const counts = toldOf(days.map(({ value }) => value));
  const numbers = counts.flatMap((count) => drawnOf(count) ?? []);
  const told = numbers.filter((number) => number > 0).length;
  if (days.length > MOST_DAYS || told < 2 || told < counts.length - numbers.length) {
    return null;
  }
  const most = Math.max(...numbers);
  return days.map(({ at }, index) => {
    const count = counts[index] ?? 0;
    const drawn = drawnOf(count);
    return { at, count, height: drawn === null ? null : (drawn / most) * 100 };
  });
}

/** How the event went on paper: hour by hour, or day by day where the hours are too small to be told. */
export type Course =
  | Readonly<{ kind: "curve"; hourly: boolean; curve: Curve }>
  | Readonly<{ kind: "days"; days: readonly DayBar[] }>;

/** Null when nothing is left that says something: the lists then have the room. */
export function courseOf(activity: Activity): Course | null {
  const hours = activity.unit === "hour" ? curveOf(activity) : null;
  if (hours !== null) {
    return { kind: "curve", hourly: true, curve: hours };
  }
  const buckets = daysOf(activity);
  const days = barsOf(buckets);
  if (days !== null) {
    return { kind: "days", days };
  }
  const curve = buckets.length > MOST_DAYS ? curveOf({ unit: "day", buckets }) : null;
  return curve === null ? null : { kind: "curve", hourly: false, curve };
}

/** How steep the curve is in each spot: flat in every top and every bottom, so it never swings past one. */
function slopesOf(spots: readonly Spot[]): readonly number[] {
  const rise = spots
    .slice(1)
    .map(({ x, y }, index) => (y - (spots[index]?.y ?? 0)) / (x - (spots[index]?.x ?? 0)));
  return spots.map((_, index) => {
    const before = rise[index - 1] ?? rise[index] ?? 0;
    const after = rise[index] ?? before;
    return before * after <= 0 ? 0 : (2 * before * after) / (before + after);
  });
}

const round = (value: number): number => Math.round(value * 100) / 100;

/** A soft line through every spot, as the path of an SVG: between two of them it stays between their heights. */
export function softLine(spots: readonly Spot[]): string {
  const slopes = slopesOf(spots);
  return spots
    .map(({ x, y }, index) => {
      const from = spots[index - 1];
      if (from === undefined) {
        return `M${round(x)} ${round(y)}`;
      }
      const third = (x - from.x) / 3;
      const leaves = from.y + (slopes[index - 1] ?? 0) * third;
      const arrives = y - (slopes[index] ?? 0) * third;
      return `C${round(from.x + third)} ${round(leaves)} ${round(x - third)} ${round(arrives)} ${round(x)} ${round(y)}`;
    })
    .join(" ");
}
