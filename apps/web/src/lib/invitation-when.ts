import { withoutDayComma, zoneLabel, type Language } from "@questify/shared";

type Runs = Readonly<{ startsAt: string; endsAt: string; timezone: string }>;

/** An evening that ends after midnight still belongs to its day, up to this hour. */
const NIGHT_ENDS = 6;
const DAY = 86_400_000;

const locale = (language: Language): string =>
  language === "ar" ? "ar-u-ca-gregory-nu-latn" : "en-GB";

/** Not every browser writes the same spaces around a dash, or the same comma, as the server; one kind keeps a line the same. */
const oneWay = (text: string): string => withoutDayComma(text.replaceAll(/\s/gu, " "));

function hourOf(date: Date, timeZone: string): number {
  const written = new Intl.DateTimeFormat("en-GB", { timeZone, hour: "2-digit", hourCycle: "h23" });
  return Number(written.format(date));
}

/** Whether the event is one day, or one evening that runs past midnight. */
function isOneDay(start: Date, end: Date, timeZone: string): boolean {
  const day = new Intl.DateTimeFormat("en-CA", { timeZone, dateStyle: "short" });
  return (
    day.format(start) === day.format(end) ||
    (end.getTime() - start.getTime() < DAY && hourOf(end, timeZone) < NIGHT_ENDS)
  );
}

/**
 * When an event is, as an invitation writes it: its days in large, and under them its hours in the event's own zone,
 * which is named. The year stands there only when it is not this one.
 */
export function whenOf(
  { startsAt, endsAt, timezone }: Runs,
  now: Date,
  language: Language,
): Readonly<{ days: string; hours: string }> {
  const start = new Date(startsAt);
  const end = new Date(endsAt);
  const oneDay = isOneDay(start, end, timezone);
  const year = (date: Date) =>
    new Intl.DateTimeFormat("en", { timeZone: timezone, year: "numeric" }).format(date);
  const days = new Intl.DateTimeFormat(locale(language), {
    timeZone: timezone,
    ...(oneDay ? { weekday: "long" } : {}),
    day: "numeric",
    month: "long",
    ...(year(start) === year(now) ? {} : { year: "numeric" }),
  });
  const hours = new Intl.DateTimeFormat(locale(language), {
    timeZone: timezone,
    ...(oneDay ? {} : { weekday: "short" }),
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  });
  return {
    days: oneWay(oneDay ? days.format(start) : days.formatRange(start, end)),
    hours: oneWay(
      `${hours.format(start)} – ${hours.format(end)} (${zoneLabel(timezone, language)})`,
    ),
  };
}
