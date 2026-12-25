import { eventDayOf, toLocalInput, type TeamSession } from "@questify/shared";
import { isRecord } from "#src/lib/is-record.ts";
import { between, later } from "#src/lib/wall-clock.ts";

/**
 * The agenda as evenings: which days there are, which hours of one are drawn, and where a session stands in it. All of it
 * is counted in minutes from the midnight a day begins with, on the event's own clock, so what starts at half past
 * midnight stands after what starts at eleven.
 */

/** When the event runs, on which clock, and the hour its own day begins with. */
export type EventClock = Readonly<{
  zone: string;
  dayStartHour: number;
  startsAt: string;
  endsAt: string;
}>;

/** The event's clock in the answer that holds the event; undefined for anything else. */
export function readClock(body: unknown): EventClock | undefined {
  const event = isRecord(body) ? body["event"] : undefined;
  if (!isRecord(event)) {
    return undefined;
  }
  const { timezone, dayStartHour, startsAt, endsAt } = event;
  return typeof timezone === "string" &&
    typeof dayStartHour === "number" &&
    typeof startsAt === "string" &&
    typeof endsAt === "string"
    ? { zone: timezone, dayStartHour, startsAt, endsAt }
    : undefined;
}

const HOUR = 60;
const DAY = 24 * HOUR;
const MINUTE_MS = 60_000;

const hourBefore = (minute: number): number => Math.floor(minute / HOUR) * HOUR;
const hourAfter = (minute: number): number => Math.ceil(minute / HOUR) * HOUR;

const midnight = (day: string): string => `${day}T00:00`;
const localOf = (instant: string | number, zone: string): string =>
  toLocalInput(new Date(instant), zone);

/** A moment as minutes of a day; more than a day's worth after the next midnight. */
export const minuteOf = (day: string, instant: string | number, zone: string): number =>
  between(midnight(day), localOf(instant, zone)) / MINUTE_MS;

/** The wall clock at a minute of a day, as a date-time field holds it. */
export const localAt = (day: string, minute: number): string =>
  later(midnight(day), minute * MINUTE_MS);

/** The time of day at a minute, the same in both languages: "00:30" for 1470. */
export const clockAt = (minute: number): string => localAt("2000-01-01", minute).slice(11);

/** The event day a session belongs to: one that starts before the day does is the evening before's. */
export const dayOf = (startsAt: string, { zone, dayStartHour }: EventClock): string =>
  eventDayOf(new Date(startsAt), zone, dayStartHour);

const nextDay = (day: string): string => later(midnight(day), DAY * MINUTE_MS).slice(0, 10);

/** The event's first and last day. An event from midnight opens on that date, not in the evening before. */
function endDays({ zone, dayStartHour, startsAt, endsAt }: EventClock) {
  const opens = localOf(startsAt, zone);
  return {
    first: opens.endsWith("T00:00")
      ? opens.slice(0, 10)
      : eventDayOf(new Date(startsAt), zone, dayStartHour),
    last: eventDayOf(new Date(Date.parse(endsAt) - 1), zone, dayStartHour),
  };
}

/** More days than this are a season: only the days that have something are named. */
const NAMED_DAYS = 14;

/** Every day of the event itself; none for a season. */
function ownDays(clock: EventClock): readonly string[] {
  const { first, last } = endDays(clock);
  const days: string[] = [];
  for (let day = first; day <= last; day = nextDay(day)) {
    days.push(day);
    if (days.length > NAMED_DAYS) {
      return [];
    }
  }
  return days;
}

/** The days the agenda has a tab for: the event's own, and any other a session stands on. */
export const agendaDays = (
  sessions: readonly TeamSession[],
  clock: EventClock,
): readonly string[] =>
  [
    ...new Set([...ownDays(clock), ...sessions.map(({ startsAt }) => dayOf(startsAt, clock))]),
  ].toSorted();

/** The day that is looked at first: today, or else the first one that still has something to come, or anything at all. */
export function firstDay(
  days: readonly string[],
  sessions: readonly TeamSession[],
  clock: EventClock,
  now: number,
): string | undefined {
  const today = eventDayOf(new Date(now), clock.zone, clock.dayStartHour);
  const dayOfFirst = (some: readonly TeamSession[]): string | undefined =>
    some.map(({ startsAt }) => dayOf(startsAt, clock)).toSorted()[0];
  return days.includes(today)
    ? today
    : (dayOfFirst(sessions.filter(({ endsAt }) => Date.parse(endsAt) > now)) ??
        dayOfFirst(sessions) ??
        days[0]);
}

/** From when until when, in minutes of the day. */
export type Span = Readonly<{ from: number; to: number }>;

/** What is still to come (nothing), running or over at a minute of the day; nothing either while no minute counts. */
export const phaseOf = ({ from, to }: Span, now: number | null): "past" | "now" | undefined =>
  now === null || now < from ? undefined : now < to ? "now" : "past";

/** A session with its place in the day. */
export type Timed = Span & Readonly<{ session: TeamSession }>;

/** The sessions of one day, the earliest first. */
export const timedOf = (
  sessions: readonly TeamSession[],
  day: string,
  clock: EventClock,
): readonly Timed[] =>
  sessions
    .filter(({ startsAt }) => dayOf(startsAt, clock) === day)
    .map((session) => ({
      session,
      from: minuteOf(day, session.startsAt, clock.zone),
      to: minuteOf(day, session.endsAt, clock.zone),
    }))
    .toSorted((one, other) => one.from - other.from || one.to - other.to);

/** When the event is open on a day: a session outside it cannot be saved. */
export const openOn = (day: string, { zone, startsAt, endsAt }: EventClock): Span => ({
  from: minuteOf(day, startsAt, zone),
  to: minuteOf(day, endsAt, zone),
});

/** A day of an event that never closes is not drawn whole: from eight in the morning, and this long. */
const MORNING = 8 * HOUR;
const LONG = 14 * HOUR;

/**
 * Whether an event is open round the clock. One that opens at midnight has a date for its beginning, not an hour, so there
 * less than a whole day says it already.
 */
const neverCloses = ({ from, to }: Span): boolean =>
  to <= from || to - from >= DAY || (from === 0 && to > LONG);

/** The hours an evening of this event usually has: from the hour it opens at to the hour it closes at. */
function usualHours(clock: EventClock): Span {
  const { zone, startsAt, endsAt } = clock;
  const { first, last } = endDays(clock);
  const hours = {
    from: hourBefore(minuteOf(first, startsAt, zone)),
    to: hourAfter(minuteOf(last, endsAt, zone)),
  };
  return neverCloses(hours) ? { from: MORNING, to: MORNING + LONG } : hours;
}

/** The hours of a day that are drawn: the event's usual ones, and those of every session. */
export function hoursOf(timed: readonly Timed[], day: string, clock: EventClock): Span {
  const usual = usualHours(clock);
  const open = openOn(day, clock);
  const from = Math.max(usual.from, hourBefore(open.from));
  const to = Math.min(usual.to, hourAfter(open.to));
  const own = to > from ? [{ from, to }] : [];
  const all = [...own, ...timed];
  return all.length === 0
    ? usual
    : {
        from: hourBefore(Math.min(...all.map((span) => span.from))),
        to: hourAfter(Math.max(...all.map((span) => span.to))),
      };
}

/** A part of the day that is drawn hour by hour. A long one in which nothing happens `folds`: it can be put away. */
export type Stretch = Span & Readonly<{ folds: boolean; folded: boolean }>;

/** This many empty hours in a row can be folded into one line. */
const FOLDS_AT = 3 * HOUR;

/** The whole hours in which nothing happens anywhere, between and around the sessions. */
function emptyHours(hours: Span, timed: readonly Timed[]): readonly Span[] {
  const empty: Span[] = [];
  let free = hours.from;
  for (const { from, to } of timed) {
    if (hourBefore(from) > free) {
      empty.push({ from: free, to: hourBefore(from) });
    }
    free = Math.max(free, hourAfter(to));
  }
  return free < hours.to ? [...empty, { from: free, to: hours.to }] : empty;
}

/** The day in stretches: a long empty one is folded until somebody unfolds it (`unfolded` holds where each begins). */
export function stretchesOf(
  hours: Span,
  timed: readonly Timed[],
  unfolded: readonly number[],
): readonly Stretch[] {
  // On a day without anything every hour is a place to start.
  const long = (timed.length === 0 ? [] : emptyHours(hours, timed)).filter(
    ({ from, to }) => to - from >= FOLDS_AT,
  );
  const plain = { folds: false, folded: false } as const;
  const stretches: Stretch[] = [];
  let at = hours.from;
  for (const fold of long) {
    if (fold.from > at) {
      stretches.push({ from: at, to: fold.from, ...plain });
    }
    stretches.push({ ...fold, folds: true, folded: !unfolded.includes(fold.from) });
    at = fold.to;
  }
  return at < hours.to ? [...stretches, { from: at, to: hours.to, ...plain }] : stretches;
}

/** The line over a stretch that folds, in hours; as long as it is folded there is no more of it. */
const FOLD = 0.5;

/**
 * How far down the day a minute stands, in hours that are drawn; the last minute is the height of all of it. Where a
 * stretch that folds begins, what `ends` then ends over its line, and what starts then starts under it.
 */
export const depthOf = (stretches: readonly Stretch[], minute: number, ends = false): number =>
  stretches
    .filter(({ from }) => (ends ? minute > from : minute >= from))
    .reduce(
      (depth, { from, to, folds, folded }) =>
        depth + (folds ? FOLD : 0) + (folded ? 0 : (Math.min(minute, to) - from) / HOUR),
      0,
    );

/** Where this moment stands: at its place in the hours, or in the middle of the line they are folded into. */
export function momentOf(
  stretches: readonly Stretch[],
  now: number,
): Readonly<{ at: number; folded: boolean }> {
  const folded = stretches.some((one) => one.folded && now >= one.from && now < one.to);
  return { at: depthOf(stretches, now) - (folded ? FOLD / 2 : 0), folded };
}

/** The full hours that are drawn, by their minute. */
export const drawnHours = (stretches: readonly Stretch[]): readonly number[] =>
  stretches
    .filter(({ folded }) => !folded)
    .flatMap(({ from, to }) =>
      Array.from({ length: (to - from) / HOUR }, (_, at) => from + at * HOUR),
    );

/** Less than this, in minutes, is no place for one more session and too narrow to press; a shorter session is drawn as long. */
export const SHORTEST = 30;

/** What is left of a stretch of time once the sessions in it are taken out. */
function leftOf(span: Span, taken: readonly Span[]): readonly Span[] {
  const left: Span[] = [];
  let free = span.from;
  for (const { from, to } of taken) {
    if (from > free) {
      left.push({ from: free, to: Math.min(from, span.to) });
    }
    free = Math.max(free, to);
  }
  return free < span.to ? [...left, { from: free, to: span.to }] : left;
}

/** The empty places of one lane, hour by hour: one press on each starts a session there. */
export function emptyPlaces(
  stretches: readonly Stretch[],
  lane: readonly Timed[],
  open: Span,
): readonly Span[] {
  return drawnHours(stretches).flatMap((hour) => {
    const from = Math.max(hour, open.from);
    const to = Math.min(hour + HOUR, open.to);
    const taken = lane
      .map((one) => ({ from: one.from, to: Math.max(one.to, one.from + SHORTEST) }))
      .filter((one) => one.to > from && one.from < to);
    return (to > from ? leftOf({ from, to }, taken) : []).filter(
      (free) => free.to - free.from >= SHORTEST,
    );
  });
}

/** What stands on the line of a narrow page: a session, or the time between two in which nothing happens. */
export type Stop =
  | Readonly<{ kind: "session"; timed: Timed }>
  | Readonly<{ kind: "gap"; gap: Span }>;

/** The part of a day a session can be in: its usual hours, as far as the event is open in them. */
function freeHours(day: string, clock: EventClock): Span {
  const [hours, open] = [hoursOf([], day, clock), openOn(day, clock)];
  return { from: Math.max(hours.from, open.from), to: Math.min(hours.to, open.to) };
}

/** Where one more session of a day starts: after its last one, or with the first hour of an empty day. */
export function nextStart(timed: readonly Timed[], day: string, clock: EventClock): string {
  const ends = Math.max(...timed.map(({ to }) => to));
  const after = timed.length > 0 && ends < openOn(day, clock).to;
  return localAt(day, after ? ends : freeHours(day, clock).from);
}

/** The day as one line, with every gap in its place; a day without anything is one gap. */
export function stopsOf(timed: readonly Timed[], day: string, clock: EventClock): readonly Stop[] {
  if (timed.length === 0) {
    return [{ kind: "gap", gap: freeHours(day, clock) }];
  }
  let free = timed[0]?.from ?? 0;
  return timed.flatMap((one): Stop[] => {
    const gap = { from: free, to: one.from };
    free = Math.max(free, one.to);
    const stop = { kind: "session", timed: one } as const;
    return gap.to - gap.from >= SHORTEST ? [{ kind: "gap", gap }, stop] : [stop];
  });
}
