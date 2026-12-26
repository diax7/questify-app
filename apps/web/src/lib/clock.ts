import { withoutDayComma, type Language } from "@questify/shared";

/** A time of day in a zone, the same in both languages (ADR-018): "10:42". For a moment of the last few hours. */
export const clockIn = (at: Date, timeZone: string): string =>
  new Intl.DateTimeFormat("en-GB", {
    timeZone,
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).format(at);

const DAY_MS = 86_400_000;
/** Further away than this, a weekday could be this week's or the next one's. */
const WEEK_MS = 6 * DAY_MS;

const dayIn = (at: Date, timeZone: string): string =>
  new Intl.DateTimeFormat("en-CA", { timeZone }).format(at);

type DayPart = "weekday" | "day" | "month";

/** The day of a moment in words, by the parts that are asked for: "Fri", "2 Jan", "Fri 2 Jan". */
function dayName(
  at: Date,
  timeZone: string,
  language: Language,
  parts: readonly DayPart[],
): string {
  const length = language === "ar" ? "long" : "short";
  const has = (part: DayPart) => parts.includes(part);
  const format = new Intl.DateTimeFormat(language === "ar" ? "ar-u-ca-gregory-nu-latn" : "en-GB", {
    timeZone,
    ...(has("weekday") ? { weekday: length } : {}),
    ...(has("day") ? { day: "numeric" } : {}),
    ...(has("month") ? { month: length } : {}),
  });
  return withoutDayComma(format.format(at));
}

/**
 * When something begins, or was: with its day unless that is today, by its name within the week and by its date after that:
 * "18:00", "Fri 18:00", "2 Jan 18:00".
 */
export function dayTime(at: Date, now: number, timeZone: string, language: Language): string {
  const clock = clockIn(at, timeZone);
  if (dayIn(at, timeZone) === dayIn(new Date(now), timeZone)) {
    return clock;
  }
  const near = Math.abs(at.getTime() - now) < WEEK_MS;
  return `${dayName(at, timeZone, language, near ? ["weekday"] : ["day", "month"])} ${clock}`;
}

/**
 * Until when something lasts, as short as it can be said beside a name: "00:57", and with its day only once that is a day
 * or more ahead: "Fri 00:57". What is over is told as `dayTime` tells it. The full date belongs where the thing itself is
 * opened.
 */
export function shortTime(at: Date, now: number, timeZone: string, language: Language): string {
  const ahead = at.getTime() - now;
  return ahead >= 0 && ahead < DAY_MS
    ? clockIn(at, timeZone)
    : dayTime(at, now, timeZone, language);
}

/** A moment by its day, its date and its time, for a row that is named after it: "Fri 2 Jan 18:00". */
export const dateTime = (at: Date, timeZone: string, language: Language): string =>
  `${dayName(at, timeZone, language, ["weekday", "day", "month"])} ${clockIn(at, timeZone)}`;

/** A moment by its date and its time, in a column where all of them are compared: "2 Jan · 18:00". */
export const dateAndTime = (at: Date, timeZone: string, language: Language): string =>
  `${dateIn(at, timeZone, language)} · ${clockIn(at, timeZone)}`;

/** The date of a moment alone, where there is no room for more: "2 Jan". */
export const dateIn = (at: Date, timeZone: string, language: Language): string =>
  dayName(at, timeZone, language, ["day", "month"]);

/** A day by its name and its date, whatever the clock says on it: "Fri 2 Jan" for `2027-01-02`. */
export const dayWords = (day: string, language: Language): string =>
  dayName(new Date(`${day}T00:00:00Z`), "UTC", language, ["weekday", "day", "month"]);
