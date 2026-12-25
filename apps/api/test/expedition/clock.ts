const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;
/** Riyadh keeps UTC+3 all year. */
const RIYADH = 3 * HOUR;
/** The event's day and the Questify day both start at 04:00. */
const DAY_START = 4 * HOUR;
const QUARTER = 15 * MINUTE;
/** Today's plays are spread over at most this much of the day so far. */
const PLAY_SPAN = 9 * HOUR;

/**
 * Every date of the demo world, from one reading of the clock, so the event is always on its second day of three. Days
 * count from the event's day that `now` is in (0 is today); times of day are Riyadh's.
 */
export type Clock = Readonly<{
  now: Date;
  /** `time` ("19:30") on day `day`; a time before 04:00 is the night that ends that day. */
  at: (day: number, time: string) => Date;
  ago: (minutes: number) => Date;
  /**
   * `minutes` from this very moment, not from `now`: for what the server only takes when it lies ahead. A busy machine
   * needs minutes to build the world.
   */
  ahead: (minutes: number) => Date;
  /** About `minutes` from now, on a quarter of an hour, as printed agendas are. */
  soon: (minutes: number) => Date;
  /** A moment of today's play so far: 0 is its start, 1 is now. */
  today: (share: number) => Date;
  /** The calendar date of day `day`, as the Questify day names it. */
  date: (day: number) => string;
  /** The value a `datetime-local` field sends for this moment. */
  local: (moment: Date) => string;
}>;

const minutesOf = (time: string): number => {
  const [hours, minutes] = time.split(":").map(Number);
  return (hours ?? 0) * 60 + (minutes ?? 0);
};

export function clockAt(now: Date): Clock {
  const today = Math.floor((now.getTime() + RIYADH - DAY_START) / DAY) * DAY;
  const opened = Math.max(today + DAY_START - RIYADH, now.getTime() - PLAY_SPAN);
  const later = (minutes: number) => new Date(now.getTime() + minutes * MINUTE);
  return {
    now,
    at: (day, time) => {
      const offset = minutesOf(time) * MINUTE;
      return new Date(today + day * DAY + offset + (offset < DAY_START ? DAY : 0) - RIYADH);
    },
    ago: (minutes) => later(-minutes),
    ahead: (minutes) => new Date(Date.now() + minutes * MINUTE),
    soon: (minutes) => new Date(Math.round(later(minutes).getTime() / QUARTER) * QUARTER),
    today: (share) => new Date(opened + share * (now.getTime() - opened)),
    date: (day) => new Date(today + day * DAY).toISOString().slice(0, 10),
    local: (moment) => new Date(moment.getTime() + RIYADH).toISOString().slice(0, 16),
  };
}
