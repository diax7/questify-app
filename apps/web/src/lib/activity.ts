import type { ActivityAnalytics, Language, Participation } from "@questify/shared";
import { bucketLabel, type SeriesPoint } from "#src/lib/analytics.ts";

/**
 * What happened hour by hour (or day by day) in an event: the figures behind the overview's two lines. Every time here is
 * the event's own clock, written without a zone (`2026-12-24T18:00`), as the API answers it.
 */

export type Unit = Participation["unit"];

/** One hour, day or week: when it began and how many. */
export type Bucket = Readonly<{ at: string; value: number }>;

export type Activity = Readonly<{ unit: Unit; buckets: readonly Bucket[] }>;

const HOUR_MS = 3_600_000;
const DAY_MS = 24 * HOUR_MS;
const LENGTH: Readonly<Record<Unit, number>> = { hour: HOUR_MS, day: DAY_MS, week: 7 * DAY_MS };

const msOf = (at: string): number => Date.parse(`${at}:00Z`);
const atOf = (ms: number): string => new Date(ms).toISOString().slice(0, 16);
const dayOf = (at: string): string => at.slice(0, 10);

/** Every step from `from` up to the one that `last` lies in, the silent ones as zeros. */
function filled({ unit, buckets }: Activity, from: number, last: number): Activity {
  const known = new Map(buckets.map(({ at, value }) => [msOf(at), value]));
  const all: Bucket[] = [];
  for (let at = from; at <= last; at += LENGTH[unit]) {
    all.push({ at: atOf(at), value: known.get(at) ?? 0 });
  }
  return { unit, buckets: all };
}

const timesOf = ({ buckets }: Activity): readonly number[] => buckets.map(({ at }) => msOf(at));

/**
 * Every hour from the first one on, the silent ones as zeros, up to the one that `until` (the event's clock now) lies in:
 * a line over the hours that are there would hide the quiet ones, and end when the last thing happened.
 */
export function withQuietOnes(activity: Activity, until: string | null): Activity {
  const times = timesOf(activity);
  const [first] = times;
  return first === undefined
    ? activity
    : filled(activity, first, Math.max(...times, until === null ? 0 : msOf(until)));
}

/** When the day or the week began that `ms` lies in: a week on its Monday, as the API counts it. */
function beginOf(ms: number, unit: Unit): number {
  const day = Math.floor(ms / DAY_MS);
  // The first day of this count was a Thursday.
  return (unit === "week" ? day - ((day + 3) % 7) : day) * DAY_MS;
}

/** The same counts in longer steps: hours put together into their days, days into their weeks. */
function inSteps(activity: Activity, unit: Unit): Activity {
  if (LENGTH[activity.unit] >= LENGTH[unit]) {
    return activity;
  }
  const sums = new Map<number, number>();
  for (const { at, value } of activity.buckets) {
    const begin = beginOf(msOf(at), unit);
    sums.set(begin, (sums.get(begin) ?? 0) + value);
  }
  return { unit, buckets: [...sums].map(([ms, value]) => ({ at: atOf(ms), value })) };
}

/**
 * Lines that stand beside each other are read together: all of them in the longest step one of them is counted in, and
 * over the same time, from the first thing that happened up to `until`, the silent hours as zeros.
 */
export function sideBySide(lines: readonly Activity[], until: string | null): readonly Activity[] {
  const some = lines.filter(({ buckets }) => buckets.length > 0);
  const unit = some.reduce<Unit>(
    (longest, line) => (LENGTH[line.unit] > LENGTH[longest] ? line.unit : longest),
    "hour",
  );
  const same = lines.map((line) => inSteps(line, unit));
  const times = same.flatMap(timesOf);
  const last = Math.max(...times, until === null ? 0 : msOf(until));
  return same.map((line) =>
    line.buckets.length === 0 ? { unit, buckets: [] } : filled(line, Math.min(...times), last),
  );
}

/** How many joined in each hour, from the running count the API keeps. */
export const joinsOf = ({ unit, series }: Pick<Participation, "unit" | "series">): Activity => ({
  unit,
  buckets: series.map(({ at, joined }, index) => ({
    at,
    value: joined - (series[index - 1]?.joined ?? 0),
  })),
});

/** How many quests were finished in each hour. */
export const questsOf = ({ unit, series }: ActivityAnalytics): Activity => ({
  unit,
  buckets: series.map(({ at, completions }) => ({ at, value: completions })),
});

/** On how many days something happened. */
export const daysWith = ({ buckets }: Activity): number =>
  new Set(buckets.filter(({ value }) => value > 0).map(({ at }) => dayOf(at))).size;

/** Only today's hours; none of a line that is counted by the day. */
export const todayOf = ({ unit, buckets }: Activity, now: string): Activity => ({
  unit,
  buckets: unit === "hour" ? buckets.filter(({ at }) => dayOf(at) === dayOf(now)) : [],
});

/** A line under its name. */
export type Line<Title> = Readonly<{ title: Title; activity: Activity }>;

/** The least a line needs: with one point there is nothing to compare. */
const LEAST = 2;

/** The lines as they stand beside each other, without one that has no two points to compare. */
function paired<Title>(
  lines: readonly Line<Title>[],
  until: string | null,
): readonly Line<Title>[] {
  const same = sideBySide(
    lines.map(({ activity }) => activity),
    until,
  );
  return lines.map(({ title, activity }, index) => ({ title, activity: same[index] ?? activity }));
}

const enough = ({ activity }: Line<unknown>): boolean => activity.buckets.length >= LEAST;

/**
 * What the lines of an event show: all of it, and today hour by hour. `now` is the event's clock while it runs, else
 * null. There is no today where it would show nothing, or nothing else than everything.
 */
export function viewsOf<Title>(
  lines: readonly Line<Title>[],
  now: string | null,
): Readonly<{ all: readonly Line<Title>[]; today: readonly Line<Title>[] | null }> {
  const all = paired(lines, now).filter(enough);
  if (now === null) {
    return { all, today: null };
  }
  const hourly = lines.filter(({ activity }) => activity.unit === "hour");
  const today = paired(hourly, now)
    .map(({ title, activity }) => ({ title, activity: todayOf(activity, now) }))
    .filter(enough);
  const whole = all.some(
    ({ activity: { unit, buckets } }) =>
      unit === "hour" && buckets.length === today[0]?.activity.buckets.length,
  );
  return { all, today: today.length === 0 || whole ? null : today };
}

/** The points of the line. Where all of them lie on one day, the axis says the hours alone. */
export function pointsOf({ unit, buckets }: Activity, language: Language): readonly SeriesPoint[] {
  const oneDay = unit === "hour" && new Set(buckets.map(({ at }) => dayOf(at))).size === 1;
  return buckets.map(({ at, value }) => ({
    x: msOf(at),
    value,
    label: bucketLabel(at, unit, language, true),
    short: oneDay ? at.slice(11) : bucketLabel(at, unit, language, false),
  }));
}

/** At most this many hours of one day, and this many days or weeks, have their name under the line, on a phone too. */
const HOURS_NAMED = 6;
const DAYS_NAMED = 4;

/** Every so many hours a clock's round numbers come back. */
const ROUND_HOURS = [1, 2, 3, 4, 6, 8, 12] as const;

/** Every second, third … of them, so that no more are left than there is room for. */
const thinned = <Item>(items: readonly Item[]): readonly Item[] => {
  const step = Math.max(1, Math.ceil(items.length / DAYS_NAMED));
  return items.filter((_, index) => index % step === 0);
};

/** The round hours of one day: 00:00, 03:00, 06:00 …, as close as there is room for. */
function roundHours(buckets: readonly Bucket[]): readonly Bucket[] {
  const every = (step: number) => buckets.filter(({ at }) => Number(at.slice(11, 13)) % step === 0);
  return (
    ROUND_HOURS.map(every).find((hours) => hours.length <= HOURS_NAMED) ??
    buckets.slice(0, HOURS_NAMED)
  );
}

/** What stands under a line over time: names, each at its place in milliseconds, and where a new day begins. */
export type TimeNames = Readonly<{
  names: readonly Readonly<{ x: number; text: string }>[];
  cuts: readonly number[];
}>;

/** The first and the last hour of every day the hours lie in; a day or a week counted as one begins and ends in itself. */
function daysIn(buckets: readonly Bucket[]): readonly Readonly<{ from: Bucket; to: Bucket }>[] {
  const starts = buckets.flatMap(({ at }, index) =>
    index === 0 || dayOf(at) !== dayOf(buckets[index - 1]?.at ?? "") ? [index] : [],
  );
  return starts.flatMap((start, index) => {
    const from = buckets[start];
    const to = buckets[(starts[index + 1] ?? buckets.length) - 1];
    return from === undefined || to === undefined ? [] : [{ from, to }];
  });
}

/** The hours of one day by the clock; of several days each day's name in the middle of its hours; else days or weeks. */
export function namesOf({ unit, buckets }: Activity, language: Language): TimeNames {
  const days = daysIn(buckets);
  if (unit === "hour" && days.length < 2) {
    return {
      names: roundHours(buckets).map(({ at }) => ({ x: msOf(at), text: at.slice(11) })),
      cuts: [],
    };
  }
  return {
    names: thinned(days).map(({ from, to }) => ({
      x: (msOf(from.at) + msOf(to.at)) / 2,
      text: bucketLabel(from.at, "day", language, false),
    })),
    cuts: unit === "hour" ? days.slice(1).map(({ from }) => msOf(from.at)) : [],
  };
}
