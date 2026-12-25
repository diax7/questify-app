import { formatTimeWindow, type Language } from "@questify/shared";
import { dateTime, dayTime } from "#src/lib/clock.ts";
import type { EventView } from "#src/lib/events.ts";
import { translatorFor } from "#src/lib/language.ts";

type Unit = "day" | "hour" | "minute";

/** Two of a unit after a preposition: the browser only knows the form that stands alone («ساعتان»). */
const TWO: Readonly<Record<Unit, string>> = {
  day: "يومين",
  hour: "ساعتين",
  minute: "دقيقتين",
};

/** English has short units everybody reads; Arabic has none, so its words stand whole. */
function unitText(value: number, unit: Unit, language: Language): string {
  const arabic = language === "ar";
  if (arabic && value === 2) {
    return TWO[unit];
  }
  return new Intl.NumberFormat(`${language}-u-nu-latn`, {
    style: "unit",
    unit,
    unitDisplay: arabic ? "long" : "short",
  }).format(value);
}

/**
 * A length of time in at most two parts, for after "in" or «بعد»: "3 days 5 hr", "3 hr 12 min", «3 ساعات و12 دقيقة».
 * Never less than a minute. The browser's own words, so the Arabic noun agrees with its number.
 */
export function spanText(ms: number, language: Language): string {
  const minutes = Math.max(1, Math.round(ms / 60_000));
  const parts: readonly (readonly [number, Unit])[] =
    minutes >= 1440
      ? [
          [Math.floor(minutes / 1440), "day"],
          [Math.floor((minutes % 1440) / 60), "hour"],
        ]
      : [
          [Math.floor(minutes / 60), "hour"],
          [minutes % 60, "minute"],
        ];
  return parts
    .filter(([value]) => value > 0)
    .map(([value, unit]) => unitText(value, unit, language))
    .join(language === "ar" ? " و" : " ");
}

type Runs = Pick<EventView, "startsAt" | "endsAt" | "timezone">;

/**
 * The days an event runs, in its own zone: "24 – 26 Dec 2026", «24–26 ديسمبر 2026». For lists, where years mix. The
 * server and the browser put spaces of different widths around the dash; one kind keeps a page drawn by both the same.
 */
export function daysText({ startsAt, endsAt, timezone }: Runs, language: Language): string {
  return new Intl.DateTimeFormat(language === "ar" ? "ar-u-ca-gregory-nu-latn" : "en-GB", {
    timeZone: timezone,
    day: "numeric",
    month: "short",
    year: "numeric",
  })
    .formatRange(new Date(startsAt), new Date(endsAt))
    .replaceAll(/\s/gu, " ");
}

type Standing = Runs & Pick<EventView, "statusNow">;

/** How long until the event starts, or ends once it runs; none while the page does not know the time, or once it is past. */
function countdown(event: Standing, now: number | null, language: Language): readonly string[] {
  const live = event.statusNow === "live";
  const left = now === null ? 0 : Date.parse(live ? event.endsAt : event.startsAt) - now;
  const says = live ? "studio.endsIn" : "studio.startsIn";
  return left > 0 ? [translatorFor(language)(says, { time: spanText(left, language) })] : [];
}

/**
 * When an event runs, as facts for under its name: how long until it starts or ends, then its times. After the end only
 * its days. `now` is null until the page knows the time (`useNow`).
 */
export function whenFacts(
  event: Standing,
  now: number | null,
  language: Language,
): readonly string[] {
  const { statusNow, startsAt, endsAt, timezone } = event;
  if (statusNow === "ended" || statusNow === "archived") {
    return [daysText(event, language)];
  }
  const times = formatTimeWindow(new Date(startsAt), new Date(endsAt), timezone, language);
  return [...countdown(event, now, language), times];
}

const DAY_MS = 86_400_000;

/**
 * The same for the small head a running event has on a phone: how long it still runs, and until when, in one line. Arabic
 * has no short words for hours and months, so on the last day it leaves the date out: «الجمعة 23:30».
 */
export function untilFacts(
  event: Standing,
  now: number | null,
  language: Language,
): readonly string[] {
  const end = new Date(event.endsAt);
  const lastDay = now !== null && end.getTime() - now < DAY_MS;
  return [
    ...countdown(event, now, language),
    language === "ar" && lastDay
      ? dayTime(end, now, event.timezone, language)
      : dateTime(end, event.timezone, language),
  ];
}
