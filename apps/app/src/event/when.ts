import { toLocalInput, withArabicComma, type Language } from "@questify/shared";

const LOCALES: Readonly<Record<Language, string>> = {
  ar: "ar-u-ca-gregory-nu-latn",
  en: "en-GB",
};

/** Within six days a weekday names one day only. */
const NEAR = 6 * 86_400_000;

/**
 * A time in the event's zone, as short as it can be said: "21:30" today, "Sat 21:30" in the days around, and the date with
 * it further away.
 */
export function whenText(instant: string, now: number, zone: string, language: Language): string {
  const at = new Date(instant);
  const local = toLocalInput(at, zone);
  const clock = local.slice(11);
  if (local.slice(0, 10) === toLocalInput(new Date(now), zone).slice(0, 10)) return clock;
  const near = Math.abs(at.getTime() - now) < NEAR;
  const day = new Intl.DateTimeFormat(LOCALES[language], {
    timeZone: zone,
    weekday: "short",
    ...(near ? {} : { day: "numeric", month: "short" }),
  }).format(at);
  return withArabicComma(near ? `${day} ${clock}` : `${day}, ${clock}`, language);
}

/** The day and the time something begins, always with its date: "Tue 29 Dec, 18:00". */
export function startText(instant: string, zone: string, language: Language): string {
  const at = new Date(instant);
  const day = new Intl.DateTimeFormat(LOCALES[language], {
    timeZone: zone,
    weekday: "short",
    day: "numeric",
    month: "short",
  }).format(at);
  return withArabicComma(`${day}, ${toLocalInput(at, zone).slice(11)}`, language);
}

/**
 * The day and the time of something that is over: "24 Dec · 13:28". A line may break before the time and nowhere else: as one
 * word it would be cut inside the time where large letters leave it no room.
 */
export function dateText(instant: string, zone: string, language: Language): string {
  const at = new Date(instant);
  const day = new Intl.DateTimeFormat(LOCALES[language], {
    timeZone: zone,
    day: "numeric",
    month: "short",
  }).format(at);
  return `${day.replaceAll(" ", "\u00a0")}\u00a0· ${toLocalInput(at, zone).slice(11)}`;
}

/** A day of the phone's own calendar: "2 Nov", and with its year once that is not the running one. */
export function ownDayText(at: Date, language: Language): string {
  const thisYear = at.getFullYear() === new Date().getFullYear();
  return new Intl.DateTimeFormat(LOCALES[language], {
    day: "numeric",
    month: "short",
    ...(thisYear ? {} : { year: "numeric" }),
  }).format(at);
}

type Days = Readonly<{ startsAt: string | null; endsAt: string | null; timezone: string }>;

/** The days an event runs: "Thu 24 Dec – Sat 26 Dec", one day alone, or nothing for an event without dates. */
export function daysText({ startsAt, endsAt, timezone }: Days, language: Language): string {
  const format = new Intl.DateTimeFormat(LOCALES[language], {
    timeZone: timezone,
    weekday: "short",
    day: "numeric",
    month: "short",
  });
  const days = [startsAt, endsAt].flatMap((at) =>
    at === null ? [] : [format.format(new Date(at))],
  );
  return withArabicComma([...new Set(days)].join(" – "), language);
}

/** The phone's own zone, for a time that belongs to no event. */
export const deviceZone = (): string => Intl.DateTimeFormat().resolvedOptions().timeZone;
